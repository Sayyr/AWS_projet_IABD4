//! $connect : vérifie le jeton Cognito (?token=...) puis enregistre la connexion
//! dans la table Connections.
//!
//! Le jeton est un idToken Cognito (JWT signé en RS256). On vérifie :
//! - la signature, avec les clés publiques du User Pool (JWKS), téléchargées une
//!   fois au démarrage de l'environnement ;
//! - l'émetteur (notre User Pool), le destinataire (notre app client),
//!   l'expiration, et que c'est bien un jeton d'identité (`token_use = id`).
//! Un jeton fabriqué à la main, expiré ou venant d'un autre pool est refusé (401).

use std::collections::HashMap;
use std::time::{SystemTime, UNIX_EPOCH};

use aws_lambda_events::apigw::{ApiGatewayProxyResponse, ApiGatewayWebsocketProxyRequest};
use aws_sdk_dynamodb::{Client, types::AttributeValue};
use jsonwebtoken::{Algorithm, DecodingKey, Validation, decode, decode_header, jwk::JwkSet};
use lambda_runtime::{Error, LambdaEvent, run, service_fn};
use serde::Deserialize;

/// API Gateway ferme une connexion WebSocket au bout de 2 h au plus.
/// Au-delà de 3 h, le TTL de DynamoDB supprime les connexions restées orphelines.
const CONNECTION_TTL_SECS: u64 = 3 * 60 * 60;

/// Champs utiles d'un idToken Cognito.
#[derive(Debug, Deserialize)]
struct Claims {
    sub: String,
    /// Avec la connexion par e-mail, c'est un identifiant technique : le nom
    /// choisi à l'inscription est dans `preferred_username`.
    #[serde(rename = "cognito:username")]
    cognito_username: String,
    preferred_username: Option<String>,
    token_use: String,
}

/// Ce qu'il faut pour vérifier un jeton : les clés publiques du pool (par `kid`)
/// et les règles de validation.
struct Verifier {
    keys: HashMap<String, DecodingKey>,
    validation: Validation,
}

impl Verifier {
    async fn load(region: &str, user_pool_id: &str, client_id: &str) -> Result<Self, Error> {
        let issuer = format!("https://cognito-idp.{region}.amazonaws.com/{user_pool_id}");
        let jwks: JwkSet = reqwest::get(format!("{issuer}/.well-known/jwks.json")).await?.json().await?;
        let mut keys = HashMap::new();
        for jwk in &jwks.keys {
            if let Some(kid) = &jwk.common.key_id {
                keys.insert(kid.clone(), DecodingKey::from_jwk(jwk)?);
            }
        }
        let mut validation = Validation::new(Algorithm::RS256);
        validation.set_issuer(&[issuer]);
        validation.set_audience(&[client_id]);
        Ok(Self { keys, validation })
    }

    /// Renvoie l'utilisateur (sub, nom affiché) si le jeton est valide.
    fn verify(&self, token: &str) -> Result<(String, String), String> {
        let header = decode_header(token).map_err(|e| format!("en-tête illisible : {e}"))?;
        let kid = header.kid.ok_or("pas de kid")?;
        let key = self.keys.get(&kid).ok_or("clé inconnue")?;
        let claims = decode::<Claims>(token, key, &self.validation).map_err(|e| e.to_string())?.claims;
        if claims.token_use != "id" {
            return Err("ce n'est pas un idToken".into());
        }
        let username = claims.preferred_username.unwrap_or(claims.cognito_username);
        Ok((claims.sub, username))
    }
}

struct State {
    dynamo: Client,
    table: String,
    verifier: Verifier,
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
    state: &State,
    event: LambdaEvent<ApiGatewayWebsocketProxyRequest>,
) -> Result<ApiGatewayProxyResponse, Error> {
    let request = event.payload;
    let connection_id = request.request_context.connection_id.unwrap_or_default();

    // 1. Le jeton doit être présent et valide.
    let Some(token) = request.query_string_parameters.first("token") else {
        tracing::warn!(%connection_id, "connexion refusée : pas de jeton");
        return Ok(response(401));
    };
    let (user_id, username) = match state.verifier.verify(token) {
        Ok(user) => user,
        Err(reason) => {
            tracing::warn!(%connection_id, %reason, "connexion refusée : jeton invalide");
            return Ok(response(401));
        }
    };

    // 2. Enregistrer la connexion. `roomId` sera ajouté par joinRoom.
    let now = now_secs();
    state
        .dynamo
        .put_item()
        .table_name(&state.table)
        .item("connectionId", AttributeValue::S(connection_id.clone()))
        .item("userId", AttributeValue::S(user_id.clone()))
        .item("username", AttributeValue::S(username.clone()))
        .item("connectedAt", AttributeValue::N(now.to_string()))
        .item("expiresAt", AttributeValue::N((now + CONNECTION_TTL_SECS).to_string()))
        .send()
        .await?;

    tracing::info!(%connection_id, %user_id, %username, "connexion enregistrée");
    Ok(response(200))
}

#[tokio::main]
async fn main() -> Result<(), Error> {
    tracing_subscriber::fmt().json().without_time().init();

    // Créés une seule fois par environnement, puis réutilisés à chaque appel.
    let config = aws_config::load_from_env().await;
    let region = std::env::var("AWS_REGION")?; // fournie automatiquement par Lambda
    let state = State {
        dynamo: Client::new(&config),
        table: std::env::var("CONNECTIONS_TABLE")?,
        verifier: Verifier::load(&region, &std::env::var("USER_POOL_ID")?, &std::env::var("USER_POOL_CLIENT_ID")?)
            .await?,
    };

    let state = &state;
    run(service_fn(move |event| async move { handler(state, event).await })).await
}

#[cfg(test)]
mod tests {
    use super::*;

    fn empty_verifier() -> Verifier {
        Verifier { keys: HashMap::new(), validation: Validation::new(Algorithm::RS256) }
    }

    #[test]
    fn rejects_garbage() {
        assert!(empty_verifier().verify("pas-un-jwt").is_err());
    }

    #[test]
    fn rejects_old_mock_tokens() {
        // Les faux jetons du mode simulé (alg "none", sans kid) ne passent plus.
        let mock = "eyJhbGciOiJub25lIiwidHlwIjoiSldUIn0.eyJzdWIiOiJ1LTEiLCJjb2duaXRvOnVzZXJuYW1lIjoiZGVtbyIsImV4cCI6NDEwMjQ0NDgwMH0.mock";
        assert!(empty_verifier().verify(mock).is_err());
    }

    #[test]
    fn display_name_prefers_preferred_username() {
        let claims: Claims = serde_json::from_str(
            r#"{"sub":"s","cognito:username":"8f1c-uuid","preferred_username":"leo","token_use":"id"}"#,
        )
        .unwrap();
        assert_eq!(claims.preferred_username.unwrap_or(claims.cognito_username), "leo");
    }
}
