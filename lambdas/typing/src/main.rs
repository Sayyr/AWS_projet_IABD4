//! Route `typing` : prévient les autres membres du salon que quelqu'un écrit.
//!
//! Reçoit `{"action":"typing","roomId":"general"}` (au plus toutes les 2 s par client).
//! Rien n'est enregistré : si un envoi se perd, l'indicateur manque, sans conséquence.
//! Les demandes invalides sont donc ignorées, sans message d'erreur à l'écran.

use aws_lambda_events::apigw::{ApiGatewayProxyResponse, ApiGatewayWebsocketProxyRequest};
use aws_sdk_apigatewaymanagement::Client as WsClient;
use aws_sdk_dynamodb::Client as DynamoClient;
use common::{broadcast, response, room_connections, ws_client};
use lambda_runtime::{Error, LambdaEvent, run, service_fn};
use shared::{ClientAction, ServerEvent, TypingAction, TypingEvent, is_known_room};

struct State {
    dynamo: DynamoClient,
    ws: WsClient,
    connections_table: String,
}

async fn handler(
    state: &State,
    event: LambdaEvent<ApiGatewayWebsocketProxyRequest>,
) -> Result<ApiGatewayProxyResponse, Error> {
    let request = event.payload;
    let connection_id = request.request_context.connection_id.unwrap_or_default();
    let room_id = match serde_json::from_str::<ClientAction>(&request.body.unwrap_or_default()) {
        Ok(ClientAction::Typing(TypingAction { room_id })) if is_known_room(&room_id) => room_id,
        _ => return Ok(response(400)),
    };

    // Une seule lecture : elle donne à la fois l'identité de l'auteur et les destinataires.
    let connections = room_connections(&state.dynamo, &state.connections_table, &room_id).await?;
    let Some(author) = connections.iter().find(|c| c.connection_id == connection_id) else {
        return Ok(response(403)); // pas dans ce salon
    };
    let event = ServerEvent::Typing(TypingEvent {
        room_id,
        user_id: author.user_id.clone(),
        username: author.username.clone(),
    });
    let targets: Vec<String> =
        connections.iter().filter(|c| c.user_id != author.user_id).map(|c| c.connection_id.clone()).collect();
    broadcast(&state.dynamo, &state.ws, &state.connections_table, &targets, &event).await;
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
    };

    let state = &state;
    run(service_fn(move |event| async move { handler(state, event).await })).await
}
