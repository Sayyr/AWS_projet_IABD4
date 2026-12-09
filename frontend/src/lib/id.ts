export function randomId(): string {
  return crypto.randomUUID()
}

/** Petite attente, utile pour simuler la latence réseau des services mockés. */
export function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}
