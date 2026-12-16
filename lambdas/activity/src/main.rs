//! `GET /activity` : exécute les trois requêtes Athena du tableau de bord.
//!
//! Appelée par API Gateway HTTP, qui a déjà vérifié le jeton Cognito. Le SQL n'est pas ici :
//! ce sont les requêtes enregistrées dans Athena (`template.yaml`), lues au démarrage.
//! On ne lit que le data lake S3, jamais les tables du chat.

use std::time::Duration;

use aws_sdk_athena::{
    Client,
    types::{QueryExecutionState, ResultReuseByAgeConfiguration, ResultReuseConfiguration},
};
use lambda_runtime::{Error, LambdaEvent, run, service_fn};
use shared::{ActiveUser, ActivityReport, ActivitySql, HourVolume, RoomVolume};

/// Une ligne de résultat : toutes les valeurs d'Athena arrivent sous forme de texte.
type Row = Vec<String>;

struct State {
    athena: Client,
    workgroup: String,
    sql: ActivitySql,
}

async fn named_query(athena: &Client, variable: &str) -> Result<String, Error> {
    let id = std::env::var(variable)?;
    let output = athena.get_named_query().named_query_id(id).send().await?;
    let query = output.named_query.ok_or("requête enregistrée introuvable")?;
    Ok(query.query_string)
}

/// Lance une requête, attend sa fin et renvoie ses lignes et le volume lu dans S3.
async fn query(state: &State, sql: &str) -> Result<(Vec<Row>, i64), Error> {
    // Un résultat de moins d'une minute est réutilisé : rafraîchir la page ne relit pas S3.
    let reuse = ResultReuseConfiguration::builder()
        .result_reuse_by_age_configuration(
            ResultReuseByAgeConfiguration::builder().enabled(true).max_age_in_minutes(1).build(),
        )
        .build();
    let id = state
        .athena
        .start_query_execution()
        .work_group(&state.workgroup)
        .query_string(sql)
        .result_reuse_configuration(reuse)
        .send()
        .await?
        .query_execution_id
        .ok_or("Athena n'a pas renvoyé d'identifiant")?;

    // Athena est asynchrone. Le délai maximal est celui de la Lambda.
    let scanned = loop {
        let output = state.athena.get_query_execution().query_execution_id(&id).send().await?;
        let execution = output.query_execution.ok_or("exécution introuvable")?;
        let status = execution.status.ok_or("exécution sans état")?;
        match status.state {
            Some(QueryExecutionState::Succeeded) => {
                break execution.statistics.and_then(|s| s.data_scanned_in_bytes).unwrap_or(0);
            }
            Some(QueryExecutionState::Failed | QueryExecutionState::Cancelled) => {
                return Err(format!("requête Athena échouée : {:?}", status.state_change_reason).into());
            }
            _ => tokio::time::sleep(Duration::from_millis(200)).await,
        }
    };

    let results = state.athena.get_query_results().query_execution_id(&id).send().await?;
    let rows = results
        .result_set
        .and_then(|set| set.rows)
        .unwrap_or_default()
        .into_iter()
        .skip(1) // la première ligne contient les noms de colonnes
        .map(|row| {
            row.data.unwrap_or_default().into_iter().map(|d| d.var_char_value.unwrap_or_default()).collect()
        })
        .collect();
    Ok((rows, scanned))
}

fn room_volume(row: Row) -> Result<RoomVolume, Error> {
    let [room, messages] = <[String; 2]>::try_from(row).map_err(|_| "colonnes inattendues (salons)")?;
    Ok(RoomVolume { room, messages: messages.parse()? })
}

fn hour_volume(row: Row) -> Result<HourVolume, Error> {
    let [hour, messages] = <[String; 2]>::try_from(row).map_err(|_| "colonnes inattendues (heures)")?;
    Ok(HourVolume { hour: hour.parse()?, messages: messages.parse()? })
}

fn active_user(row: Row) -> Result<ActiveUser, Error> {
    let [username, messages, rooms, last_seen] =
        <[String; 4]>::try_from(row).map_err(|_| "colonnes inattendues (utilisateurs)")?;
    Ok(ActiveUser { username, messages: messages.parse()?, rooms: rooms.parse()?, last_seen })
}

async fn handler(state: &State, _event: LambdaEvent<serde_json::Value>) -> Result<ActivityReport, Error> {
    // Les trois requêtes tournent en même temps.
    let ((rooms, a), (hours, b), (users, c)) = tokio::try_join!(
        query(state, &state.sql.by_room),
        query(state, &state.sql.by_hour),
        query(state, &state.sql.active_users),
    )?;
    let report = ActivityReport {
        by_room: rooms.into_iter().map(room_volume).collect::<Result<_, _>>()?,
        by_hour: hours.into_iter().map(hour_volume).collect::<Result<_, _>>()?,
        active_users: users.into_iter().map(active_user).collect::<Result<_, _>>()?,
        sql: state.sql.clone(),
        scanned_bytes: a + b + c,
    };
    tracing::info!(scanned_bytes = report.scanned_bytes, "tableau de bord calculé");
    // API Gateway transforme ce JSON en réponse 200.
    Ok(report)
}

#[tokio::main]
async fn main() -> Result<(), Error> {
    tracing_subscriber::fmt().json().without_time().init();

    let config = aws_config::load_from_env().await;
    let athena = Client::new(&config);
    let sql = ActivitySql {
        by_room: named_query(&athena, "QUERY_BY_ROOM").await?,
        by_hour: named_query(&athena, "QUERY_BY_HOUR").await?,
        active_users: named_query(&athena, "QUERY_ACTIVE_USERS").await?,
    };
    let state = State { athena, workgroup: std::env::var("ATHENA_WORKGROUP")?, sql };

    let state = &state;
    run(service_fn(move |event| async move { handler(state, event).await })).await
}

#[cfg(test)]
mod tests {
    use super::*;

    fn row(values: &[&str]) -> Row {
        values.iter().map(|v| v.to_string()).collect()
    }

    #[test]
    fn parses_athena_rows() {
        assert_eq!(room_volume(row(&["general", "12"])).unwrap().messages, 12);
        assert_eq!(hour_volume(row(&["21", "3"])).unwrap().hour, 21);
        assert_eq!(active_user(row(&["leo", "5", "2", "2026-12-16T20:00:00Z"])).unwrap().rooms, 2);
    }

    #[test]
    fn rejects_unexpected_columns() {
        assert!(room_volume(row(&["general"])).is_err());
        assert!(hour_volume(row(&["minuit", "3"])).is_err());
    }
}
