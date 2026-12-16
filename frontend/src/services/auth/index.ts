import { config } from '../../config'
import type { AuthService } from './AuthService'
import { createCognitoAuth } from './cognitoAuth'
import { createMockAuth } from './mockAuth'

/**
 * Point d'entrée unique de l'auth : Cognito dès que VITE_COGNITO_USER_POOL_ID et
 * VITE_COGNITO_CLIENT_ID sont renseignés, sinon l'auth simulée.
 */
export const authService: AuthService =
  config.cognito.userPoolId && config.cognito.clientId ? createCognitoAuth() : createMockAuth()

export * from './AuthService'
