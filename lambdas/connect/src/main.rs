//! $connect : lit l'utilisateur dans le JWT (?token=...) et enregistre la
//! connexion dans la table Connections.
//!
//! Limite connue : la signature du JWT n'est pas encore vérifiée (elle le sera
//! avec Cognito). On lit seulement son contenu, comme le fait le mock du front.

use std::time::{SystemTime, UNIX_EPOCH};

use aws_lambda_events::apigw::{ApiGatewayProxyResponse, ApiGatewayWebsocketProxyRequest};
use aws_sdk_dynamodb::{types::AttributeValue, Client};
use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
use lambda_runtime::{run, service_fn, Error, LambdaEvent};
use serde::Deserialize;

/// API Gateway ferme une connexion WebSocket au bout de 2 h au plus.
/// Au-delà de 3 h, le TTL de DynamoDB supprime les connexions restées orphelines.
const CONNECTION_TTL_SECS: u64 = 3 * 60 * 60;

/// Champs utiles d'un jeton d'identité Cognito (et du jeton simulé du front).
#[derive(Debug, Deserialize)]
struct Claims {
    sub: String,
    #[serde(rename = "cognito:username")]
    username: String,
    exp: u64,
}

/// Décode la partie centrale d'un JWT (header.payload.signature), sans vérifier la signature.
fn decode_claims(token: &str) -> Option<Claims> {
    let payload = token.split('.').nth(1)?;
    let bytes = URL_SAFE_NO_PAD.decode(payload.trim_end_matches('=')).ok()?;
    serde_json::from_slice(&bytes).ok()
}

fn now_secs() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0)
}

fn response(status: i64) -> ApiGatewayProxyResponse {
    let mut response = ApiGatewayProxyResponse::default();
    response.status_code = status;
    response
}

async fn handler(
    client: &Client,
    table: &str,
    event: LambdaEvent<ApiGatewayWebsocketProxyRequest>,
) -> Result<ApiGatewayProxyResponse, Error> {
    let request = event.payload;
    let connection_id = request.request_context.connection_id.unwrap_or_default();

    // 1. Le jeton doit être présent, lisible et pas expiré.
    let Some(token) = request.query_string_parameters.first("token") else {
        tracing::warn!(%connection_id, "connexion refusée : pas de jeton");
        return Ok(response(401));
    };
    let Some(claims) = decode_claims(token) else {
        tracing::warn!(%connection_id, "connexion refusée : jeton illisible");
        return Ok(response(401));
    };
    let now = now_secs();
    if claims.exp <= now {
        tracing::warn!(%connection_id, "connexion refusée : jeton expiré");
        return Ok(response(401));
    }

    // 2. Enregistrer la connexion. `roomId` sera ajouté par joinRoom.
    client
        .put_item()
        .table_name(table)
        .item("connectionId", AttributeValue::S(connection_id.clone()))
        .item("userId", AttributeValue::S(claims.sub.clone()))
        .item("username", AttributeValue::S(claims.username.clone()))
        .item("connectedAt", AttributeValue::N(now.to_string()))
        .item("expiresAt", AttributeValue::N((now + CONNECTION_TTL_SECS).to_string()))
        .send()
        .await?;

    tracing::info!(%connection_id, user_id = %claims.sub, username = %claims.username, "connexion enregistrée");
    Ok(response(200))
}

#[tokio::main]
async fn main() -> Result<(), Error> {
    tracing_subscriber::fmt().json().without_time().init();

    // Créés une seule fois par environnement, puis réutilisés à chaque appel.
    let config = aws_config::load_from_env().await;
    let client = Client::new(&config);
    let table = std::env::var("CONNECTIONS_TABLE")?;

    let client = &client;
    let table = table.as_str();
    run(service_fn(move |event| async move { handler(client, table, event).await })).await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn decodes_mock_token() {
        // Même forme que fakeJwt() dans frontend/src/services/auth/mockAuth.ts.
        let payload = URL_SAFE_NO_PAD.encode(
            r#"{"sub":"u-1","email":"demo@hodhod.dev","cognito:username":"demo","exp":4102444800}"#,
        );
        let token = format!("eyJhbGciOiJub25lIn0.{payload}.mock");
        let claims = decode_claims(&token).unwrap();
        assert_eq!(claims.sub, "u-1");
        assert_eq!(claims.username, "demo");
        assert_eq!(claims.exp, 4102444800);
    }

    #[test]
    fn rejects_garbage() {
        assert!(decode_claims("pas-un-jwt").is_none());
        assert!(decode_claims("a.%%%.c").is_none());
    }
}
