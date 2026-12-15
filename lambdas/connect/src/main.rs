use aws_lambda_events::apigw::{ApiGatewayProxyResponse, ApiGatewayWebsocketProxyRequest};
use lambda_runtime::{run, service_fn, Error, LambdaEvent};

// Function that is called for each event. Each event have a payload (so the event itself) and a
// context (which is information like the request ID, remaining time before timeout and the function
// name)
// The return type is either Ok(response) or Err(e)
// Its async because other lambdas will call DynamoDB which is the network I/O



async fn handler(event: LambdaEvent<ApiGatewayWebsocketProxyRequest>) -> Result<ApiGatewayProxyResponse, Error> {
    let connection_id = event.payload.request_context.connection_id.unwrap_or_default();

    tracing::info!(%connection_id, "nouvelle connection"); // Write a log line that shows up in cloudwatch

    let mut response = ApiGatewayProxyResponse::default();
    response.status_code = 200;
    Ok(response)
}



#[tokio::main]
async fn main() -> Result<(), Error> {
    // This sets up where tracing logs go: to standard output (Lambda captures it and sends it to CloudWatch), formatted as JSON, without a timestamp (CloudWatch adds its own). It runs once, at startup.
    tracing_subscriber::fmt().json().without_time().init(); 

    run(service_fn(handler)).await
}
