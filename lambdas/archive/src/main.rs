//! Archivage : copie chaque nouveau message de la table Messages dans le data lake S3.
//!
//! Déclenchée par DynamoDB Streams (et non par API Gateway) : elle reçoit un lot
//! d'insertions et écrit un fichier JSON par message, rangé par salon et par date :
//! `messages/room=<salon>/date=<AAAA-MM-JJ>/<messageId>.json`.
//! Athena lit ces dossiers comme des partitions et ne parcourt que ceux utiles.
//!
//! Si un envoi vers S3 échoue, la Lambda renvoie une erreur et le lot est rejoué.
//! C'est sans risque : un même message donne toujours le même fichier, donc pas de doublon.

use aws_lambda_events::dynamodb::{Event, EventRecord};
use aws_sdk_s3::{Client, primitives::ByteStream};
use lambda_runtime::{Error, LambdaEvent, run, service_fn};
use shared::ChatMessage;

struct State {
    s3: Client,
    bucket: String,
}

/// Chemin du message dans le data lake. La date (UTC) est le début de `sentAt`.
/// `None` si `sentAt` est trop court pour contenir une date.
fn object_key(message: &ChatMessage) -> Option<String> {
    let date = message.sent_at.get(..10)?;
    Some(format!("messages/room={}/date={date}/{}.json", message.room_id, message.message_id))
}

/// Le message contenu dans un enregistrement du flux. `None` si ce n'est pas une
/// insertion, ou si le message est illisible (le rejouer ne le réparerait pas).
fn message_of(record: EventRecord) -> Option<ChatMessage> {
    if record.event_name != "INSERT" {
        return None;
    }
    serde_dynamo::from_item(record.change.new_image)
        .inspect_err(|e| tracing::error!(error = %e, "message illisible ignoré"))
        .ok()
}

async fn handler(state: &State, event: LambdaEvent<Event>) -> Result<(), Error> {
    let mut archived = 0;
    for message in event.payload.records.into_iter().filter_map(message_of) {
        let Some(key) = object_key(&message) else {
            tracing::error!(message_id = %message.message_id, "date illisible, message ignoré");
            continue;
        };
        state
            .s3
            .put_object()
            .bucket(&state.bucket)
            .key(&key)
            .content_type("application/json")
            // Une seule ligne de JSON par fichier : c'est le format attendu par Athena.
            .body(ByteStream::from(serde_json::to_vec(&message)?))
            .send()
            .await?;
        archived += 1;
    }
    tracing::info!(archived, "messages archivés");
    Ok(())
}

#[tokio::main]
async fn main() -> Result<(), Error> {
    tracing_subscriber::fmt().json().without_time().init();

    let config = aws_config::load_from_env().await;
    let state = State { s3: Client::new(&config), bucket: std::env::var("DATA_LAKE_BUCKET")? };

    let state = &state;
    run(service_fn(move |event| async move { handler(state, event).await })).await
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Un enregistrement tel que DynamoDB Streams l'envoie.
    fn record(event_name: &str) -> EventRecord {
        let event: Event = serde_json::from_value(serde_json::json!({
            "Records": [{
                "eventID": "1", "eventName": event_name, "eventVersion": "1.1",
                "eventSource": "aws:dynamodb", "awsRegion": "eu-north-1",
                "dynamodb": {
                    "ApproximateCreationDateTime": 1797205711.0,
                    "Keys": { "roomId": { "S": "general" }, "messageId": { "S": "01JF" } },
                    "NewImage": {
                        "roomId": { "S": "general" }, "messageId": { "S": "01JF" },
                        "sentAt": { "S": "2026-12-16T20:00:00Z" }, "userId": { "S": "u-1" },
                        "username": { "S": "leo" }, "content": { "S": "Salut\nà tous" },
                        "clientMsgId": { "S": "c-1" }
                    },
                    "SequenceNumber": "1", "SizeBytes": 10, "StreamViewType": "NEW_IMAGE"
                }
            }]
        }))
        .unwrap();
        event.records.into_iter().next().unwrap()
    }

    #[test]
    fn insert_goes_to_its_partition() {
        let message = message_of(record("INSERT")).unwrap();
        assert_eq!(object_key(&message).unwrap(), "messages/room=general/date=2026-12-16/01JF.json");
        // Le saut de ligne du texte reste échappé : le fichier tient sur une ligne.
        assert!(!serde_json::to_string(&message).unwrap().contains('\n'));
    }

    #[test]
    fn other_events_are_ignored() {
        assert!(message_of(record("MODIFY")).is_none());
        assert!(message_of(record("REMOVE")).is_none());
    }
}
