//! Route `sendMessage` : enregistre un message et le diffuse à tout le salon.
//!
//! Reçoit `{"action":"sendMessage","roomId":"general","content":"…","clientMsgId":"…"}`, puis :
//! 1. vérifie le contenu (non vide, longueur maximale) ;
//! 2. vérifie que l'expéditeur est bien dans ce salon et récupère son identité ;
//! 3. crée le `ChatMessage` (identifiant ULID, horodatage) et l'écrit dans Messages ;
//! 4. l'envoie à toutes les connexions du salon (expéditeur compris : son front
//!    remplace alors son message « en attente » grâce à `clientMsgId`).

use std::time::SystemTime;

use aws_lambda_events::apigw::{ApiGatewayProxyResponse, ApiGatewayWebsocketProxyRequest};
use aws_sdk_apigatewaymanagement::Client as WsClient;
use aws_sdk_dynamodb::{types::AttributeValue, Client as DynamoClient};
use common::{broadcast, message_to_item, response, room_connections, send_error, string_attr, ws_client};
use lambda_runtime::{Error, LambdaEvent, run, service_fn};
use shared::{
    ChatMessage, ClientAction, ErrorCode, MAX_MESSAGE_LENGTH, MessageEvent, SendMessageAction, ServerEvent,
};

struct State {
    dynamo: DynamoClient,
    ws: WsClient,
    connections_table: String,
    messages_table: String,
    /// Adresse publique du dossier des images (voir get_upload_url).
    media_url: String,
}

/// Vérifie le contenu d'un message. Renvoie le texte nettoyé, ou le message d'erreur à afficher.
fn validate(action: &SendMessageAction, media_url: &str) -> Result<String, &'static str> {
    let content = action.content.trim().to_string();
    if content.is_empty() && action.attachment.is_none() {
        return Err("Le message est vide.");
    }
    if content.chars().count() > MAX_MESSAGE_LENGTH {
        return Err("Le message est trop long.");
    }
    // Seulement des images déposées chez nous : pas d'adresse externe affichée chez les autres.
    if action.attachment.as_ref().is_some_and(|a| !a.url.starts_with(media_url)) {
        return Err("Image non acceptée.");
    }
    if action.client_msg_id.is_empty() {
        return Err("clientMsgId manquant.");
    }
    Ok(content)
}

async fn handler(
    state: &State,
    event: LambdaEvent<ApiGatewayWebsocketProxyRequest>,
) -> Result<ApiGatewayProxyResponse, Error> {
    let request = event.payload;
    let connection_id = request.request_context.connection_id.unwrap_or_default();
    let body = request.body.unwrap_or_default();

    // 1. Lire et vérifier la demande.
    let action = match serde_json::from_str::<ClientAction>(&body) {
        Ok(ClientAction::SendMessage(action)) => action,
        _ => {
            send_error(&state.ws, &connection_id, ErrorCode::BadRequest, "Requête sendMessage invalide.").await;
            return Ok(response(400));
        }
    };
    let content = match validate(&action, &state.media_url) {
        Ok(content) => content,
        Err(reason) => {
            send_error(&state.ws, &connection_id, ErrorCode::BadRequest, reason).await;
            return Ok(response(400));
        }
    };

    // 2. Qui envoie, et depuis quel salon ? (enregistré par connect et joinRoom)
    let sender = state
        .dynamo
        .get_item()
        .table_name(&state.connections_table)
        .key("connectionId", AttributeValue::S(connection_id.clone()))
        .send()
        .await?
        .item;
    let Some(sender) = sender else {
        send_error(&state.ws, &connection_id, ErrorCode::Unauthorized, "Connexion inconnue, reconnectez-vous.").await;
        return Ok(response(401));
    };
    if string_attr(&sender, "roomId").as_deref() != Some(action.room_id.as_str()) {
        send_error(&state.ws, &connection_id, ErrorCode::NotInRoom, "Rejoignez le salon avant d'écrire.").await;
        return Ok(response(403));
    }
    let (Some(user_id), Some(username)) = (string_attr(&sender, "userId"), string_attr(&sender, "username")) else {
        return Err("connexion incomplète dans la table".into());
    };

    // 3. Créer et enregistrer le message. L'ULID commence par l'horodatage :
    //    trier par messageId revient à trier par date.
    let message = ChatMessage {
        room_id: action.room_id.clone(),
        message_id: ulid::Ulid::generate().to_string(),
        sent_at: humantime::format_rfc3339_seconds(SystemTime::now()).to_string(),
        user_id,
        username,
        content,
        attachment: action.attachment,
        client_msg_id: Some(action.client_msg_id),
    };
    state
        .dynamo
        .put_item()
        .table_name(&state.messages_table)
        .set_item(Some(message_to_item(&message)?))
        .send()
        .await?;

    // 4. Envoyer le message à toutes les connexions du salon (index byRoom),
    //    en parallèle ; les connexions mortes (410 Gone) sont supprimées.
    let targets: Vec<String> = room_connections(&state.dynamo, &state.connections_table, &message.room_id)
        .await?
        .into_iter()
        .map(|c| c.connection_id)
        .collect();
    let event = ServerEvent::Message(MessageEvent { message: message.clone() });
    let delivered = broadcast(&state.dynamo, &state.ws, &state.connections_table, &targets, &event).await;

    tracing::info!(
        %connection_id,
        room_id = %message.room_id,
        message_id = %message.message_id,
        recipients = targets.len(),
        delivered,
        "message diffusé"
    );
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
        messages_table: std::env::var("MESSAGES_TABLE")?,
        media_url: std::env::var("MEDIA_URL")?,
    };

    let state = &state;
    run(service_fn(move |event| async move { handler(state, event).await })).await
}

#[cfg(test)]
mod tests {
    use super::*;
    use shared::{Attachment, AttachmentKind};

    const MEDIA: &str = "https://site.example/media/";

    fn action(content: &str) -> SendMessageAction {
        SendMessageAction {
            room_id: "general".into(),
            content: content.into(),
            client_msg_id: "c-1".into(),
            attachment: None,
        }
    }

    #[test]
    fn trims_and_accepts() {
        assert_eq!(validate(&action("  salut  "), MEDIA).unwrap(), "salut");
    }

    #[test]
    fn rejects_empty_and_too_long() {
        assert!(validate(&action("   "), MEDIA).is_err());
        assert!(validate(&action(&"a".repeat(MAX_MESSAGE_LENGTH + 1)), MEDIA).is_err());
        assert!(validate(&action(&"é".repeat(MAX_MESSAGE_LENGTH)), MEDIA).is_ok());
    }

    #[test]
    fn accepts_only_our_images() {
        let with_image = |url: &str| SendMessageAction {
            attachment: Some(Attachment { kind: AttachmentKind::Image, url: url.into(), name: None }),
            ..action("")
        };
        assert!(validate(&with_image("https://site.example/media/a.jpg"), MEDIA).is_ok());
        assert!(validate(&with_image("https://ailleurs.example/a.jpg"), MEDIA).is_err());
    }

    #[test]
    fn ulid_sorts_by_time() {
        let first = ulid::Ulid::generate().to_string();
        std::thread::sleep(std::time::Duration::from_millis(2));
        let second = ulid::Ulid::generate().to_string();
        assert!(first < second);
    }
}
