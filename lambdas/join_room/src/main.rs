//! Route `joinRoom` : rattache la connexion à un salon et lui renvoie l'historique.
//!
//! Reçoit `{"action":"joinRoom","roomId":"general"}`, puis :
//! 1. vérifie que le salon existe ;
//! 2. enregistre `roomId` sur la connexion (elle apparaît alors dans l'index byRoom) ;
//! 3. lit les derniers messages du salon ;
//! 4. les renvoie au client dans un événement `roomHistory` ;
//! 5. envoie la nouvelle liste des membres (`presence`) au salon rejoint, et à
//!    l'ancien salon si la connexion vient d'en changer.

use aws_lambda_events::apigw::{ApiGatewayProxyResponse, ApiGatewayWebsocketProxyRequest};
use aws_sdk_apigatewaymanagement::Client as WsClient;
use aws_sdk_dynamodb::{
    Client as DynamoClient,
    types::{AttributeValue, ReturnValue},
};
use common::{SendError, broadcast_presence, message_from_item, response, send_error, send_to, ws_client};
use lambda_runtime::{Error, LambdaEvent, run, service_fn};
use shared::{
    ChatMessage, ClientAction, ErrorCode, HISTORY_LIMIT, JoinRoomAction, RoomHistoryEvent, ServerEvent,
    is_known_room,
};

/// Tout ce qui est créé une fois au démarrage et réutilisé à chaque appel.
struct State {
    dynamo: DynamoClient,
    ws: WsClient,
    connections_table: String,
    messages_table: String,
}

async fn handler(
    state: &State,
    event: LambdaEvent<ApiGatewayWebsocketProxyRequest>,
) -> Result<ApiGatewayProxyResponse, Error> {
    let request = event.payload;
    let connection_id = request.request_context.connection_id.unwrap_or_default();
    let body = request.body.unwrap_or_default();

    // 1. Lire et vérifier la demande.
    let room_id = match serde_json::from_str::<ClientAction>(&body) {
        Ok(ClientAction::JoinRoom(JoinRoomAction { room_id })) => room_id,
        _ => {
            send_error(&state.ws, &connection_id, ErrorCode::BadRequest, "Requête joinRoom invalide.").await;
            return Ok(response(400));
        }
    };
    if !is_known_room(&room_id) {
        send_error(&state.ws, &connection_id, ErrorCode::BadRequest, "Ce salon n'existe pas.").await;
        return Ok(response(400));
    }

    // 2. Rattacher la connexion au salon. La condition évite de recréer une
    //    connexion que disconnect (ou le TTL) a déjà supprimée. UPDATED_OLD
    //    renvoie l'ancien roomId, pour prévenir l'ancien salon du départ.
    let update = state
        .dynamo
        .update_item()
        .table_name(&state.connections_table)
        .key("connectionId", AttributeValue::S(connection_id.clone()))
        .update_expression("SET roomId = :room")
        .condition_expression("attribute_exists(connectionId)")
        .expression_attribute_values(":room", AttributeValue::S(room_id.clone()))
        .return_values(ReturnValue::UpdatedOld)
        .send()
        .await;
    let previous_room = match update {
        Ok(output) => output
            .attributes
            .and_then(|old| old.get("roomId").and_then(|v| v.as_s().ok().cloned())),
        Err(e) => {
            if e.as_service_error().is_some_and(|s| s.is_conditional_check_failed_exception()) {
                send_error(&state.ws, &connection_id, ErrorCode::Unauthorized, "Connexion inconnue, reconnectez-vous.")
                    .await;
                return Ok(response(401));
            }
            return Err(e.into());
        }
    };

    // 3. Les derniers messages : tri décroissant sur messageId (ULID = ordre
    //    chronologique), limité, puis remis du plus ancien au plus récent.
    let output = state
        .dynamo
        .query()
        .table_name(&state.messages_table)
        .key_condition_expression("roomId = :room")
        .expression_attribute_values(":room", AttributeValue::S(room_id.clone()))
        .scan_index_forward(false)
        .limit(HISTORY_LIMIT as i32)
        .send()
        .await?;
    let mut messages: Vec<ChatMessage> = output
        .items
        .unwrap_or_default()
        .into_iter()
        .filter_map(|item| match message_from_item(item) {
            Ok(message) => Some(message),
            Err(e) => {
                tracing::warn!(error = %e, "message illisible ignoré");
                None
            }
        })
        .collect();
    messages.reverse();
    let count = messages.len();

    // 4. Envoyer l'historique au client.
    let history = ServerEvent::RoomHistory(RoomHistoryEvent { room_id: room_id.clone(), messages });
    match send_to(&state.ws, &connection_id, &history).await {
        Ok(()) => {}
        Err(SendError::Gone) => tracing::info!(%connection_id, "client parti avant la réponse"),
        Err(e) => return Err(e.into()),
    }

    tracing::info!(%connection_id, %room_id, count, "salon rejoint");

    // 5. Prévenir les salons concernés. Un échec ici ne doit pas faire échouer
    //    joinRoom : l'historique est déjà envoyé.
    if let Err(e) = broadcast_presence(&state.dynamo, &state.ws, &state.connections_table, &room_id, None).await {
        tracing::warn!(error = %e, %room_id, "présence non diffusée");
    }
    if let Some(previous) = previous_room.filter(|previous| *previous != room_id) {
        let departed = Some(connection_id.as_str());
        if let Err(e) =
            broadcast_presence(&state.dynamo, &state.ws, &state.connections_table, &previous, departed).await
        {
            tracing::warn!(error = %e, room_id = %previous, "présence non diffusée");
        }
    }

    Ok(response(200))
}

#[tokio::main]
async fn main() -> Result<(), Error> {
    tracing_subscriber::fmt().json().without_time().init();

    let config = aws_config::load_from_env().await;
    let state = State {
        dynamo: DynamoClient::new(&config),
        ws: ws_client(&config, &std::env::var("WS_ENDPOINT")?),
        connections_table: std::env::var("CONNECTIONS_TABLE")?,
        messages_table: std::env::var("MESSAGES_TABLE")?,
    };

    let state = &state;
    run(service_fn(move |event| async move { handler(state, event).await })).await
}
