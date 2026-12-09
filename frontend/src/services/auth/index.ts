import type { AuthService } from './AuthService'
import { createMockAuth } from './mockAuth'

/**
 * Point d'entrée unique de l'auth. Pour brancher Cognito (feature 3) :
 * écrire createCognitoAuth() qui implémente AuthService, puis la choisir ici
 * quand config.cognito.userPoolId est renseigné.
 */
export const authService: AuthService = createMockAuth()

export * from './AuthService'
