//! Code partagé par les Lambdas (et seulement par elles : le front n'en dépend pas).

use std::collections::HashMap;

use aws_config::SdkConfig;
use aws_lambda_events::apigw::ApiGatewayProxyResponse;
use aws_sdk_apigatewaymanagement::{error::DisplayErrorContext, primitives::Blob, Client as WsClient};
use aws_sdk_dynamodb::types::AttributeValue;
use shared::{ChatMessage, ErrorCode, ServerEvent};

/// Réponse renvoyée à API Gateway. Pour une route WebSocket autre que $connect,
/// le code est seulement journalisé : ce qu'on envoie au client passe par `send_to`.
pub fn response(status: i64) -> ApiGatewayProxyResponse {
    let mut response = ApiGatewayProxyResponse::default();
    response.status_code = status;
    response
}

/// Client `postToConnection`, configuré sur l'URL de gestion de notre API
/// (https://<api-id>.execute-api.<région>.amazonaws.com/<stage>).
/// Sans cette URL, tous les envois échouent.
pub fn ws_client(sdk_config: &SdkConfig, endpoint: &str) -> WsClient {
    let config = aws_sdk_apigatewaymanagement::config::Builder::from(sdk_config)
        .endpoint_url(endpoint)
        .build();
    WsClient::from_conf(config)
}

#[derive(Debug, thiserror::Error)]
pub enum SendError {
    #[error("connexion fermée (410 Gone)")]
    Gone,
    #[error("sérialisation JSON impossible : {0}")]
    Serialize(#[from] serde_json::Error),
    #[error("échec de postToConnection : {0}")]
    Api(String),
}

/// Envoie un événement à un client. `SendError::Gone` : le client est parti,
/// il faut supprimer sa connexion.
pub async fn send_to(client: &WsClient, connection_id: &str, event: &ServerEvent) -> Result<(), SendError> {
    let body = serde_json::to_vec(event)?;
    match client
        .post_to_connection()
        .connection_id(connection_id)
        .data(Blob::new(body))
        .send()
        .await
    {
        Ok(_) => Ok(()),
        Err(e) if e.as_service_error().is_some_and(|s| s.is_gone_exception()) => Err(SendError::Gone),
        Err(e) => Err(SendError::Api(DisplayErrorContext(&e).to_string())),
    }
}

/// Envoie un événement `error` au client, sans faire échouer la Lambda si l'envoi rate.
pub async fn send_error(client: &WsClient, connection_id: &str, code: ErrorCode, message: &str) {
    if let Err(e) = send_to(client, connection_id, &ServerEvent::error(code, message)).await {
        tracing::warn!(%connection_id, error = %e, "impossible d'envoyer l'erreur au client");
    }
}

/// Un élément de la table Messages -> `ChatMessage`.
/// Les attributs DynamoDB portent les mêmes noms que le JSON (roomId, messageId…).
pub fn message_from_item(item: HashMap<String, AttributeValue>) -> Result<ChatMessage, serde_dynamo::Error> {
    serde_dynamo::from_item(item)
}

/// `ChatMessage` -> élément de la table Messages.
pub fn message_to_item(message: &ChatMessage) -> Result<HashMap<String, AttributeValue>, serde_dynamo::Error> {
    serde_dynamo::to_item(message)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn message_round_trip() {
        let message = ChatMessage {
            room_id: "general".into(),
            message_id: "01JF0000000000000000000000".into(),
            sent_at: "2026-12-15T18:00:00Z".into(),
            user_id: "u-leo".into(),
            username: "leo".into(),
            content: "Salut".into(),
            attachment: None,
            client_msg_id: Some("c-1".into()),
        };
        let item = message_to_item(&message).unwrap();
        // Les clés de la table doivent s'appeler exactement comme dans template.yaml.
        assert!(item.contains_key("roomId") && item.contains_key("messageId"));
        assert!(!item.contains_key("attachment"));
        assert_eq!(message_from_item(item).unwrap(), message);
    }
}
