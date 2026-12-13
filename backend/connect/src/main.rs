//! Route $connect : enregistre la connexion dans la table Connections.
//!
//! Étape 1 (repli prévu par le CLAUDE.md) : pseudo lu dans `?username=`.
//! La vérification du JWT Cognito (`?token=`) viendra remplacer ce repli.

use aws_lambda_events::apigw::{ApiGatewayProxyResponse, ApiGatewayWebsocketProxyRequest};
use aws_sdk_dynamodb::{Client, types::AttributeValue};
use lambda_runtime::{Error, LambdaEvent, service_fn};
use shared::{CONNECTION_TTL_SECS, http_response, init_tracing, now_secs};

const MAX_USERNAME_LEN: usize = 32;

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
    let req = event.payload;
    let Some(connection_id) = req.request_context.connection_id else {
        tracing::warn!("événement sans connectionId");
        return Ok(http_response(400));
    };

    let username: String = req
        .query_string_parameters
        .first("username")
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("anonyme")
        .chars()
        .take(MAX_USERNAME_LEN)
        .collect();

    let now = now_secs();
    app.ddb
        .put_item()
        .table_name(&app.table)
        .item("connectionId", AttributeValue::S(connection_id.clone()))
        .item("username", AttributeValue::S(username.clone()))
        .item("connectedAt", AttributeValue::N(now.to_string()))
        .item("expiresAt", AttributeValue::N((now + CONNECTION_TTL_SECS).to_string()))
        .send()
        .await?;

    tracing::info!(%connection_id, %username, "connexion enregistrée");
    Ok(http_response(200))
}
