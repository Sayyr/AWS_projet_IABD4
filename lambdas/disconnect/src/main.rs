//! $disconnect : supprime la connexion de la table Connections.
//!
//! API Gateway appelle cette route quand un client ferme le WebSocket, mais sans
//! garantie (coupure brutale, etc.) : le TTL de la table rattrape les oublis.

use aws_lambda_events::apigw::{ApiGatewayProxyResponse, ApiGatewayWebsocketProxyRequest};
use aws_sdk_dynamodb::{types::AttributeValue, Client};
use lambda_runtime::{run, service_fn, Error, LambdaEvent};

async fn handler(
    client: &Client,
    table: &str,
    event: LambdaEvent<ApiGatewayWebsocketProxyRequest>,
) -> Result<ApiGatewayProxyResponse, Error> {
    let connection_id = event.payload.request_context.connection_id.unwrap_or_default();

    // Supprimer un élément qui n'existe pas n'est pas une erreur : DynamoDB ne fait rien.
    client
        .delete_item()
        .table_name(table)
        .key("connectionId", AttributeValue::S(connection_id.clone()))
        .send()
        .await?;

    tracing::info!(%connection_id, "connexion supprimée");

    // Le client est déjà parti : API Gateway ignore ce code, mais il faut en renvoyer un.
    let mut response = ApiGatewayProxyResponse::default();
    response.status_code = 200;
    Ok(response)
}

#[tokio::main]
async fn main() -> Result<(), Error> {
    tracing_subscriber::fmt().json().without_time().init();

    let config = aws_config::load_from_env().await;
    let client = Client::new(&config);
    let table = std::env::var("CONNECTIONS_TABLE")?;

    let client = &client;
    let table = table.as_str();
    run(service_fn(move |event| async move { handler(client, table, event).await })).await
}
