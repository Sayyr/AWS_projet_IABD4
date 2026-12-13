//! Code commun aux Lambdas du chat.
//! Pour l'instant : logs, réponses HTTP pour API Gateway, durée de vie des connexions.
//! Les types du contrat WebSocket (export ts-rs) arriveront avec join_room / send_message.

use aws_lambda_events::apigw::ApiGatewayProxyResponse;
use std::time::{SystemTime, UNIX_EPOCH};

/// Durée de vie d'une ligne Connections (attribut TTL `expiresAt`), en secondes.
pub const CONNECTION_TTL_SECS: u64 = 2 * 60 * 60;

/// Logs JSON vers CloudWatch, niveau réglable par RUST_LOG (info par défaut).
pub fn init_tracing() {
    tracing_subscriber::fmt()
        .json()
        .with_env_filter(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| tracing_subscriber::EnvFilter::new("info")),
        )
        .with_target(false)
        .without_time() // CloudWatch horodate déjà chaque ligne
        .init();
}

/// Secondes depuis l'epoch Unix.
pub fn now_secs() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

/// Réponse renvoyée à API Gateway. Sur $connect, un code != 2xx refuse la connexion.
pub fn http_response(status: i64) -> ApiGatewayProxyResponse {
    let mut resp = ApiGatewayProxyResponse::default();
    resp.status_code = status;
    resp
}
