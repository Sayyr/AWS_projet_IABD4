import { config } from '../config'
import type { ActivityReport } from '../types/contract'

/**
 * Résultats des requêtes Athena sur le data lake (jamais sur les tables du chat).
 * API Gateway vérifie l'idToken, puis la Lambda `activity` lance les requêtes.
 */
export async function fetchActivityReport(idToken: string, signal: AbortSignal): Promise<ActivityReport> {
  const response = await fetch(config.activityUrl, { headers: { Authorization: `Bearer ${idToken}` }, signal })
  if (!response.ok) throw new Error(`Le tableau de bord n’a pas pu être calculé (erreur ${response.status}).`)
  return (await response.json()) as ActivityReport
}
