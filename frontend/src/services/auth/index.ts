import type { AuthService } from './AuthService'
import { createCognitoAuth } from './cognitoAuth'

/** Point d'entrée unique de l'auth. */
export const authService: AuthService = createCognitoAuth()

export * from './AuthService'
