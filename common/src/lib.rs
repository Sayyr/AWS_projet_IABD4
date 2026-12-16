//! Code partagé par les Lambdas (et seulement par elles : le front n'en dépend pas).

use std::collections::HashMap;

use aws_config::SdkConfig;
use aws_lambda_events::apigw::ApiGatewayProxyResponse;
use aws_sdk_apigatewaymanagement::{error::DisplayErrorContext, primitives::Blob, Client as WsClient};
use aws_sdk_dynamodb::{Client as DynamoClient, types::AttributeValue};
use futures::future::join_all;
use shared::{ChatMessage, ErrorCode, Member, PresenceEvent, ServerEvent};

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

/// Lit un attribut texte d'un élément DynamoDB.
pub fn string_attr(item: &HashMap<String, AttributeValue>, name: &str) -> Option<String> {
    item.get(name)?.as_s().ok().cloned()
}

/// Une connexion présente dans un salon (lue dans l'index byRoom).
pub struct RoomConnection {
    pub connection_id: String,
    pub user_id: String,
    pub username: String,
}

/// Toutes les connexions d'un salon, grâce à l'index byRoom.
pub async fn room_connections(
    dynamo: &DynamoClient,
    connections_table: &str,
    room_id: &str,
) -> Result<Vec<RoomConnection>, aws_sdk_dynamodb::Error> {
    let items = dynamo
        .query()
        .table_name(connections_table)
        .index_name("byRoom")
        .key_condition_expression("roomId = :room")
        .expression_attribute_values(":room", AttributeValue::S(room_id.to_string()))
        .send()
        .await?
        .items
        .unwrap_or_default();
    Ok(items
        .iter()
        .filter_map(|item| {
            Some(RoomConnection {
                connection_id: string_attr(item, "connectionId")?,
                user_id: string_attr(item, "userId")?,
                username: string_attr(item, "username")?,
            })
        })
        .collect())
}

/// Les membres à afficher : une entrée par utilisateur, même s'il a plusieurs onglets ouverts.
pub fn members_of(connections: &[RoomConnection]) -> Vec<Member> {
    let mut members: Vec<Member> = Vec::new();
    for connection in connections {
        if !members.iter().any(|m| m.user_id == connection.user_id) {
            members.push(Member { user_id: connection.user_id.clone(), username: connection.username.clone() });
        }
    }
    members
}

/// Envoie un événement à plusieurs connexions en parallèle. Les connexions mortes
/// (410 Gone) sont supprimées de la table. Renvoie le nombre d'envois réussis.
pub async fn broadcast(
    dynamo: &DynamoClient,
    ws: &WsClient,
    connections_table: &str,
    targets: &[String],
    event: &ServerEvent,
) -> usize {
    let results = join_all(targets.iter().map(|target| send_to(ws, target, event))).await;
    let mut delivered = 0;
    for (target, result) in targets.iter().zip(results) {
        match result {
            Ok(()) => delivered += 1,
            Err(SendError::Gone) => {
                tracing::info!(connection_id = %target, "connexion morte supprimée");
                let _ = dynamo
                    .delete_item()
                    .table_name(connections_table)
                    .key("connectionId", AttributeValue::S(target.clone()))
                    .send()
                    .await;
            }
            Err(e) => tracing::warn!(connection_id = %target, error = %e, "envoi impossible"),
        }
    }
    delivered
}

/// Envoie à tout le salon la liste complète de ses membres (événement `presence`).
/// À appeler dès que la composition d'un salon change : arrivée, changement de salon, départ.
///
/// `departed` : la connexion qui vient de quitter le salon, s'il y en a une. L'index byRoom
/// est mis à jour avec un léger retard et peut encore la contenir : on l'écarte nous-mêmes,
/// sinon le salon verrait toujours en ligne quelqu'un qui est parti.
pub async fn broadcast_presence(
    dynamo: &DynamoClient,
    ws: &WsClient,
    connections_table: &str,
    room_id: &str,
    departed: Option<&str>,
) -> Result<(), aws_sdk_dynamodb::Error> {
    let mut connections = room_connections(dynamo, connections_table, room_id).await?;
    connections.retain(|c| Some(c.connection_id.as_str()) != departed);
    let event = ServerEvent::Presence(PresenceEvent { room_id: room_id.to_string(), members: members_of(&connections) });
    let targets: Vec<String> = connections.into_iter().map(|c| c.connection_id).collect();
    let delivered = broadcast(dynamo, ws, connections_table, &targets, &event).await;
    tracing::info!(%room_id, connections = targets.len(), delivered, "présence diffusée");
    Ok(())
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

    #[test]
    fn one_member_per_user() {
        let c = |id: &str, user: &str| RoomConnection {
            connection_id: id.into(),
            user_id: user.into(),
            username: user.into(),
        };
        // leo a deux onglets ouverts : il ne doit apparaître qu'une fois.
        let members = members_of(&[c("a", "leo"), c("b", "demo"), c("c", "leo")]);
        assert_eq!(members.len(), 2);
    }
}
