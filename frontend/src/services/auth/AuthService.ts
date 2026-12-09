import type { Session } from '../../types/domain'

/**
 * Interface calquée sur les flux Cognito User Pool (app client sans secret).
 * L'implémentation réelle utilisera amazon-cognito-identity-js ou les appels
 * InitiateAuth / SignUp / ConfirmSignUp / ForgotPassword / ConfirmForgotPassword.
 */
export interface AuthService {
  signUp(input: { username: string; email: string; password: string }): Promise<void>
  confirmSignUp(input: { email: string; code: string }): Promise<void>
  resendCode(email: string): Promise<void>
  signIn(input: { email: string; password: string }): Promise<Session>
  signOut(): Promise<void>
  /** Session courante si un jeton encore valide est stocké, sinon null. */
  currentSession(): Session | null
  forgotPassword(email: string): Promise<void>
  confirmForgotPassword(input: { email: string; code: string; newPassword: string }): Promise<void>
}

/** Codes d'erreur alignés sur les exceptions Cognito, pour des messages lisibles. */
export type AuthErrorCode =
  | 'UsernameExistsException'
  | 'UserNotFoundException'
  | 'NotAuthorizedException'
  | 'UserNotConfirmedException'
  | 'CodeMismatchException'
  | 'InvalidPasswordException'

export class AuthError extends Error {
  readonly code: AuthErrorCode
  constructor(code: AuthErrorCode, message: string) {
    super(message)
    this.code = code
  }
}

/** Même politique que le User Pool par défaut : 8 caractères, une majuscule, une minuscule, un chiffre. */
export function passwordProblems(password: string): string[] {
  const problems: string[] = []
  if (password.length < 8) problems.push('8 caractères minimum')
  if (!/[A-Z]/.test(password)) problems.push('une majuscule')
  if (!/[a-z]/.test(password)) problems.push('une minuscule')
  if (!/[0-9]/.test(password)) problems.push('un chiffre')
  return problems
}
