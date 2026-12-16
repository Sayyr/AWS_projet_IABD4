//! Contrat des messages WebSocket, partagé entre les Lambdas et le front.
//!
//! `cargo test -p shared` génère les types TypeScript dans
//! `frontend/src/types/generated/` ; `frontend/src/types/contract.ts` les réexporte.
//!
//! - Client -> serveur : discriminé par `action` (API Gateway route sur `$request.body.action`).
//! - Serveur -> client : discriminé par `type`.

use serde::{Deserialize, Serialize};
use ts_rs::TS;

/// Taille maximale d'un message (en caractères), appliquée côté front et côté back.
pub const MAX_MESSAGE_LENGTH: usize = 1000;

/// Taille maximale d'une image, en octets. Le front la réduit avant l'envoi.
pub const MAX_IMAGE_BYTES: u32 = 2 * 1024 * 1024;

/// Nombre de messages renvoyés par `joinRoom`.
pub const HISTORY_LIMIT: usize = 50;

/// Salons fixes (identifiants). Les noms, icônes et descriptions sont dans le front.
pub const ROOM_IDS: [&str; 4] = ["general", "projet-aws", "entraide", "random"];

pub fn is_known_room(room_id: &str) -> bool {
    ROOM_IDS.contains(&room_id)
}

// ---------------------------------------------------------------------------
// Données
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "lowercase")]
#[ts(export)]
pub enum AttachmentKind {
    Image,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct Attachment {
    pub kind: AttachmentKind,
    /// URL publique (ou présignée en lecture) de l'image dans S3.
    pub url: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub name: Option<String>,
}

/// Un message tel que stocké dans DynamoDB et envoyé aux clients.
/// `message_id`, `sent_at`, `user_id` et `username` sont fixés par le back.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct ChatMessage {
    pub room_id: String,
    /// Identifiant unique (ULID : triable par date).
    pub message_id: String,
    /// Horodatage ISO 8601 UTC, ex. "2026-12-10T18:42:07Z".
    pub sent_at: String,
    /// `sub` Cognito de l'auteur.
    pub user_id: String,
    pub username: String,
    pub content: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub attachment: Option<Attachment>,
    /// Renvoyé tel quel pour que l'émetteur réconcilie son message optimiste.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub client_msg_id: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct Member {
    pub user_id: String,
    pub username: String,
}

// ---------------------------------------------------------------------------
// Client -> serveur
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(tag = "action", rename_all = "camelCase")]
#[ts(export)]
pub enum ClientAction {
    JoinRoom(JoinRoomAction),
    SendMessage(SendMessageAction),
    /// Indicateur « en train d'écrire ».
    Typing(TypingAction),
    /// Demande d'URL présignée S3 pour l'envoi d'une image.
    GetUploadUrl(GetUploadUrlAction),
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct JoinRoomAction {
    pub room_id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct SendMessageAction {
    pub room_id: String,
    pub content: String,
    pub client_msg_id: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub attachment: Option<Attachment>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct TypingAction {
    pub room_id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct GetUploadUrlAction {
    pub request_id: String,
    pub content_type: String,
    /// Taille du fichier en octets, vérifiée par S3 au moment du dépôt.
    pub content_length: u32,
}

// ---------------------------------------------------------------------------
// Serveur -> client
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(tag = "type", rename_all = "camelCase")]
#[ts(export)]
pub enum ServerEvent {
    RoomHistory(RoomHistoryEvent),
    Message(MessageEvent),
    Presence(PresenceEvent),
    Typing(TypingEvent),
    UploadUrl(UploadUrlEvent),
    Error(ErrorEvent),
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct RoomHistoryEvent {
    pub room_id: String,
    /// Les derniers messages, du plus ancien au plus récent.
    pub messages: Vec<ChatMessage>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct MessageEvent {
    pub message: ChatMessage,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct PresenceEvent {
    pub room_id: String,
    /// Liste complète des membres connectés au salon (pas un diff).
    pub members: Vec<Member>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct TypingEvent {
    pub room_id: String,
    pub user_id: String,
    pub username: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct UploadUrlEvent {
    pub request_id: String,
    /// URL présignée PUT.
    pub upload_url: String,
    /// URL finale à mettre dans `attachment.url`.
    pub file_url: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct ErrorEvent {
    pub code: ErrorCode,
    pub message: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
#[ts(export)]
pub enum ErrorCode {
    BadRequest,
    NotInRoom,
    Unauthorized,
    Internal,
}

// ---------------------------------------------------------------------------
// Tableau de bord (GET /activity, résultats des requêtes Athena)
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct ActivityReport {
    pub by_room: Vec<RoomVolume>,
    pub by_hour: Vec<HourVolume>,
    pub active_users: Vec<ActiveUser>,
    /// Le SQL exécuté, pour l'afficher à côté des résultats.
    pub sql: ActivitySql,
    /// Volume lu dans S3 par les trois requêtes (0 si les résultats ont été réutilisés).
    #[ts(type = "number")]
    pub scanned_bytes: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct RoomVolume {
    pub room: String,
    pub messages: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct HourVolume {
    /// Heure de Paris, de 0 à 23.
    pub hour: u32,
    pub messages: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct ActiveUser {
    pub username: String,
    pub messages: u32,
    pub rooms: u32,
    pub last_seen: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct ActivitySql {
    pub by_room: String,
    pub by_hour: String,
    pub active_users: String,
}

impl ServerEvent {
    pub fn error(code: ErrorCode, message: impl Into<String>) -> Self {
        ServerEvent::Error(ErrorEvent { code, message: message.into() })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn msg(client_msg_id: Option<&str>) -> ChatMessage {
        ChatMessage {
            room_id: "general".into(),
            message_id: "01JF0000000000000000000000".into(),
            sent_at: "2026-12-10T18:42:07Z".into(),
            user_id: "sub-123".into(),
            username: "shuayb".into(),
            content: "Salut !".into(),
            attachment: None,
            client_msg_id: client_msg_id.map(Into::into),
        }
    }

    #[test]
    fn room_history_format() {
        let e = ServerEvent::RoomHistory(RoomHistoryEvent { room_id: "general".into(), messages: vec![msg(None)] });
        assert_eq!(
            serde_json::to_value(&e).unwrap(),
            json!({
                "type": "roomHistory", "roomId": "general",
                "messages": [{
                    "roomId": "general", "messageId": "01JF0000000000000000000000",
                    "sentAt": "2026-12-10T18:42:07Z", "userId": "sub-123",
                    "username": "shuayb", "content": "Salut !"
                }]
            })
        );
    }

    #[test]
    fn message_event_is_wrapped() {
        let e = ServerEvent::Message(MessageEvent { message: msg(Some("c-1")) });
        let v = serde_json::to_value(&e).unwrap();
        assert_eq!(v["type"], "message");
        assert_eq!(v["message"]["clientMsgId"], "c-1");
        assert_eq!(v["message"]["content"], "Salut !");
    }

    #[test]
    fn other_server_events() {
        let p = ServerEvent::Presence(PresenceEvent {
            room_id: "general".into(),
            members: vec![Member { user_id: "u1".into(), username: "léo".into() }],
        });
        assert_eq!(
            serde_json::to_value(&p).unwrap(),
            json!({ "type": "presence", "roomId": "general", "members": [{ "userId": "u1", "username": "léo" }] })
        );
        let u = ServerEvent::UploadUrl(UploadUrlEvent {
            request_id: "r1".into(),
            upload_url: "https://put".into(),
            file_url: "https://get".into(),
        });
        assert_eq!(serde_json::to_value(&u).unwrap()["type"], "uploadUrl");
        assert_eq!(serde_json::to_value(&u).unwrap()["uploadUrl"], "https://put");
    }

    #[test]
    fn error_format() {
        let e = ServerEvent::error(ErrorCode::NotInRoom, "Rejoignez le salon avant d'écrire.");
        assert_eq!(
            serde_json::to_value(&e).unwrap(),
            json!({ "type": "error", "code": "NOT_IN_ROOM", "message": "Rejoignez le salon avant d'écrire." })
        );
    }

    #[test]
    fn client_actions_parse() {
        let j: ClientAction = serde_json::from_str(r#"{"action":"joinRoom","roomId":"entraide"}"#).unwrap();
        assert!(matches!(j, ClientAction::JoinRoom(ref r) if r.room_id == "entraide"));

        let s: ClientAction = serde_json::from_str(
            r#"{"action":"sendMessage","roomId":"general","content":"yo","clientMsgId":"c-1"}"#,
        )
        .unwrap();
        assert!(matches!(s, ClientAction::SendMessage(ref m) if m.attachment.is_none()));

        let with_image: ClientAction = serde_json::from_str(
            r#"{"action":"sendMessage","roomId":"general","content":"","clientMsgId":"c-2",
                "attachment":{"kind":"image","url":"https://x/y.jpg","name":"y.jpg"}}"#,
        )
        .unwrap();
        assert!(matches!(with_image, ClientAction::SendMessage(ref m) if m.attachment.is_some()));

        let t: ClientAction = serde_json::from_str(r#"{"action":"typing","roomId":"random"}"#).unwrap();
        assert!(matches!(t, ClientAction::Typing(_)));

        let g: ClientAction = serde_json::from_str(
            r#"{"action":"getUploadUrl","requestId":"r","contentType":"image/png","contentLength":1234}"#,
        )
        .unwrap();
        assert!(matches!(g, ClientAction::GetUploadUrl(_)));
    }

    #[test]
    fn rooms() {
        assert!(is_known_room("projet-aws"));
        assert!(!is_known_room("media"));
    }
}
