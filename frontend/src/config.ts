/**
 * Configuration lue depuis les variables d'environnement Vite (voir .env.example).
 * Sans VITE_WS_URL, le front tourne entièrement sur les services simulés.
 */
const env = import.meta.env

export const config = {
  wsUrl: (env.VITE_WS_URL as string | undefined) || '',
  cognito: {
    region: (env.VITE_COGNITO_REGION as string | undefined) || 'eu-north-1',
    userPoolId: (env.VITE_COGNITO_USER_POOL_ID as string | undefined) || '',
    clientId: (env.VITE_COGNITO_CLIENT_ID as string | undefined) || '',
  },
}

/** Vrai tant que le back n'est pas branché. */
export const isMock = !config.wsUrl
