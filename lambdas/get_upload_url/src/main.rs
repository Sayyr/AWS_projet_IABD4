//! Route `getUploadUrl` : autorise un client à déposer UNE image dans S3.
//!
//! L'image ne passe ni par le WebSocket (limité à 128 Ko) ni par une Lambda :
//! 1. on signe une URL de dépôt, valable quelques minutes, pour un fichier précis ;
//! 2. le navigateur y envoie l'image directement (PUT) ;
//! 3. il envoie ensuite un `sendMessage` dont `attachment.url` est l'adresse CloudFront.
//! Le type et la taille font partie de la signature : S3 refuse tout autre fichier.

use std::time::Duration;

use aws_lambda_events::apigw::{ApiGatewayProxyResponse, ApiGatewayWebsocketProxyRequest};
use aws_sdk_apigatewaymanagement::Client as WsClient;
use aws_sdk_s3::{Client as S3Client, config::RequestChecksumCalculation, presigning::PresigningConfig};
use common::{response, send_error, send_to, ws_client};
use lambda_runtime::{Error, LambdaEvent, run, service_fn};
use shared::{ClientAction, ErrorCode, GetUploadUrlAction, MAX_IMAGE_BYTES, ServerEvent, UploadUrlEvent};

const URL_VALIDITY: Duration = Duration::from_secs(5 * 60);

struct State {
    s3: S3Client,
    ws: WsClient,
    bucket: String,
    /// Adresse publique du dossier des images, ex. "https://xxx.cloudfront.net/media/".
    media_url: String,
}

/// Extension du fichier, ou le message d'erreur à afficher. Pas de SVG : il peut contenir du script.
fn validate(action: &GetUploadUrlAction) -> Result<&'static str, &'static str> {
    if action.content_length == 0 || action.content_length > MAX_IMAGE_BYTES {
        return Err("Image vide ou trop lourde.");
    }
    match action.content_type.as_str() {
        "image/jpeg" => Ok("jpg"),
        "image/png" => Ok("png"),
        "image/webp" => Ok("webp"),
        _ => Err("Format d'image non accepté."),
    }
}

async fn handler(
    state: &State,
    event: LambdaEvent<ApiGatewayWebsocketProxyRequest>,
) -> Result<ApiGatewayProxyResponse, Error> {
    let request = event.payload;
    let connection_id = request.request_context.connection_id.unwrap_or_default();
    let action = match serde_json::from_str::<ClientAction>(&request.body.unwrap_or_default()) {
        Ok(ClientAction::GetUploadUrl(action)) => action,
        _ => {
            send_error(&state.ws, &connection_id, ErrorCode::BadRequest, "Requête getUploadUrl invalide.").await;
            return Ok(response(400));
        }
    };
    let extension = match validate(&action) {
        Ok(extension) => extension,
        Err(reason) => {
            send_error(&state.ws, &connection_id, ErrorCode::BadRequest, reason).await;
            return Ok(response(400));
        }
    };

    // Nom choisi par le serveur : un client ne peut pas écraser l'image d'un autre.
    let file = format!("{}.{extension}", ulid::Ulid::generate());
    let presigned = state
        .s3
        .put_object()
        .bucket(&state.bucket)
        .key(format!("media/{file}"))
        .content_type(&action.content_type)
        .content_length(i64::from(action.content_length))
        .presigned(PresigningConfig::expires_in(URL_VALIDITY)?)
        .await?;

    let event = ServerEvent::UploadUrl(UploadUrlEvent {
        request_id: action.request_id,
        upload_url: presigned.uri().to_string(),
        file_url: format!("{}{file}", state.media_url),
    });
    send_to(&state.ws, &connection_id, &event).await?;
    tracing::info!(%connection_id, %file, size = action.content_length, "URL de dépôt créée");
    Ok(response(200))
}

#[tokio::main]
async fn main() -> Result<(), Error> {
    tracing_subscriber::fmt().json().without_time().init();

    let config = aws_config::load_from_env().await;
    // Sans cela, l'URL signée pourrait exiger une somme de contrôle que le navigateur n'envoie pas.
    let s3_config = aws_sdk_s3::config::Builder::from(&config)
        .request_checksum_calculation(RequestChecksumCalculation::WhenRequired)
        .build();
    let state = State {
        s3: S3Client::from_conf(s3_config),
        ws: ws_client(&config, &std::env::var("WS_ENDPOINT")?),
        bucket: std::env::var("MEDIA_BUCKET")?,
        media_url: std::env::var("MEDIA_URL")?,
    };

    let state = &state;
    run(service_fn(move |event| async move { handler(state, event).await })).await
}

#[cfg(test)]
mod tests {
    use super::*;

    fn action(content_type: &str, content_length: u32) -> GetUploadUrlAction {
        GetUploadUrlAction { request_id: "r".into(), content_type: content_type.into(), content_length }
    }

    #[test]
    fn accepts_only_small_images() {
        assert_eq!(validate(&action("image/jpeg", 1000)), Ok("jpg"));
        assert!(validate(&action("image/svg+xml", 1000)).is_err());
        assert!(validate(&action("text/html", 1000)).is_err());
        assert!(validate(&action("image/png", 0)).is_err());
        assert!(validate(&action("image/png", MAX_IMAGE_BYTES + 1)).is_err());
    }
}
