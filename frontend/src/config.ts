/** Configuration lue dans les variables d'environnement Vite (voir .env.example). */
function required(name: string): string {
  const value = import.meta.env[name] as string | undefined
  if (!value) throw new Error(`Variable ${name} absente : lancez « python3 scripts/deploy_front.py --local ».`)
  return value
}

export const config = {
  wsUrl: required('VITE_WS_URL'),
  activityUrl: required('VITE_ACTIVITY_URL'),
  cognito: {
    region: required('VITE_COGNITO_REGION'),
    clientId: required('VITE_COGNITO_CLIENT_ID'),
  },
}
