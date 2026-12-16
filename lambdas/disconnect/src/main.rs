//! $disconnect : supprime la connexion de la table Connections, puis envoie la
//! nouvelle liste des membres au salon que la connexion quitte.
//!
//! API Gateway appelle cette route quand un client ferme le WebSocket, mais sans
//! garantie (coupure brutale, etc.) : le TTL de la table rattrape les oublis.

use aws_lambda_events::apigw::{ApiGatewayProxyResponse, ApiGatewayWebsocketProxyRequest};
use aws_sdk_apigatewaymanagement::Client as WsClient;
use aws_sdk_dynamodb::{
    Client as DynamoClient,
    types::{AttributeValue, ReturnValue},
};
use common::{broadcast_presence, response, string_attr, ws_client};
use lambda_runtime::{Error, LambdaEvent, run, service_fn};

struct State {
    dynamo: DynamoClient,
    ws: WsClient,
    connections_table: String,
}

async fn handler(
    state: &State,
    event: LambdaEvent<ApiGatewayWebsocketProxyRequest>,
) -> Result<ApiGatewayProxyResponse, Error> {
    let connection_id = event.payload.request_context.connection_id.unwrap_or_default();

    // Supprimer un élément qui n'existe pas n'est pas une erreur : DynamoDB ne fait rien.
    // ALL_OLD renvoie l'élément supprimé, pour savoir quel salon prévenir.
    let deleted = state
        .dynamo
        .delete_item()
        .table_name(&state.connections_table)
        .key("connectionId", AttributeValue::S(connection_id.clone()))
        .return_values(ReturnValue::AllOld)
        .send()
        .await?
        .attributes;

    tracing::info!(%connection_id, "connexion supprimée");

    if let Some(room_id) = deleted.as_ref().and_then(|item| string_attr(item, "roomId")) {
        let departed = Some(connection_id.as_str());
        if let Err(e) =
            broadcast_presence(&state.dynamo, &state.ws, &state.connections_table, &room_id, departed).await
        {
            tracing::warn!(error = %e, %room_id, "présence non diffusée");
        }
    }

    // Le client est déjà parti : API Gateway ignore ce code, mais il faut en renvoyer un.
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
