//! Route $disconnect : supprime la connexion de la table Connections.
//! API Gateway ignore la réponse ; on renvoie 200 dans tous les cas.

use aws_lambda_events::apigw::{ApiGatewayProxyResponse, ApiGatewayWebsocketProxyRequest};
use aws_sdk_dynamodb::{Client, types::AttributeValue};
use lambda_runtime::{Error, LambdaEvent, service_fn};
use shared::{http_response, init_tracing};

struct App {
    ddb: Client,
    table: String,
}

#[tokio::main]
async fn main() -> Result<(), Error> {
    init_tracing();
    let config = aws_config::load_from_env().await;
    let app = App {
        ddb: Client::new(&config),
        table: std::env::var("CONNECTIONS_TABLE")?,
    };
    let app = &app;
    lambda_runtime::run(service_fn(move |event| handler(app, event))).await
}

async fn handler(
    app: &App,
    event: LambdaEvent<ApiGatewayWebsocketProxyRequest>,
) -> Result<ApiGatewayProxyResponse, Error> {
    let Some(connection_id) = event.payload.request_context.connection_id else {
        tracing::warn!("événement sans connectionId");
        return Ok(http_response(200));
    };

    app.ddb
        .delete_item()
        .table_name(&app.table)
        .key("connectionId", AttributeValue::S(connection_id.clone()))
        .send()
        .await?;

    tracing::info!(%connection_id, "connexion supprimée");
    Ok(http_response(200))
}
