import type { Session, User } from '../../types/domain'
import { config } from '../../config'
import { decodeJwtPayload } from '../../lib/jwt'
import { AuthError, type AuthErrorCode, type AuthService } from './AuthService'

/**
 * Auth réelle sur un User Pool Cognito, sans dépendance : appels directs à l'API
 * Cognito (SignUp, ConfirmSignUp, InitiateAuth…) avec fetch.
 *
 * - Connexion par e-mail ; le nom affiché est l'attribut `preferred_username`.
 * - Flux USER_PASSWORD_AUTH : le mot de passe part en HTTPS vers Cognito.
 * - La session (idToken) est gardée dans sessionStorage, propre à chaque onglet,
 *   donc deux onglets = deux utilisateurs pour la démo.
 * - Pas de rafraîchissement : à l'expiration de l'idToken (1 h), il faut se reconnecter.
 */

const SESSION_KEY = 'hodhod.session'

const KNOWN_CODES: AuthErrorCode[] = [
  'UsernameExistsException',
  'UserNotFoundException',
  'NotAuthorizedException',
  'UserNotConfirmedException',
  'CodeMismatchException',
  'InvalidPasswordException',
]

const MESSAGES: Record<AuthErrorCode, string> = {
  UsernameExistsException: 'Un compte existe déjà avec cet e-mail.',
  UserNotFoundException: 'Aucun compte avec cet e-mail.',
  NotAuthorizedException: 'E-mail ou mot de passe incorrect.',
  UserNotConfirmedException: 'Compte non confirmé.',
  CodeMismatchException: 'Code de confirmation invalide.',
  InvalidPasswordException: 'Mot de passe trop faible.',
}

interface IdTokenClaims {
  sub: string
  email?: string
  preferred_username?: string
  'cognito:username': string
  exp: number
}

/** Appelle une action de l'API Cognito Identity Provider. */
async function call<T = unknown>(action: string, body: Record<string, unknown>): Promise<T> {
  const { region } = config.cognito
  const response = await fetch(`https://cognito-idp.${region}.amazonaws.com/`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-amz-json-1.1',
      'X-Amz-Target': `AWSCognitoIdentityProviderService.${action}`,
    },
    body: JSON.stringify(body),
  })
  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>
  if (!response.ok) {
    // Cognito renvoie le type d'erreur dans __type, parfois préfixé ("…#CodeMismatchException").
    const type =
      String(data.__type ?? '')
        .split('#')
        .pop() ?? ''
    const message = String(data.message ?? 'Erreur Cognito.')
    if ((KNOWN_CODES as string[]).includes(type)) {
      const code = type as AuthErrorCode
      throw new AuthError(code, code === 'InvalidPasswordException' ? message : MESSAGES[code])
    }
    if (type === 'ExpiredCodeException')
      throw new AuthError('CodeMismatchException', 'Ce code a expiré, demandez-en un nouveau.')
    if (type === 'LimitExceededException' || type === 'TooManyRequestsException') {
      throw new Error('Trop de tentatives, réessayez dans quelques minutes.')
    }
    throw new Error(message)
  }
  return data as T
}

function sessionFromIdToken(idToken: string): Session {
  const claims = decodeJwtPayload<IdTokenClaims>(idToken)
  if (!claims) throw new Error('Jeton Cognito illisible.')
  const user: User = {
    userId: claims.sub,
    username: claims.preferred_username ?? claims['cognito:username'],
    email: claims.email ?? '',
  }
  return { user, idToken, expiresAt: claims.exp * 1000 }
}

export function createCognitoAuth(): AuthService {
  const clientId = config.cognito.clientId
  const normalize = (email: string) => email.trim().toLowerCase()

  return {
    async signUp({ username, email, password }) {
      await call('SignUp', {
        ClientId: clientId,
        Username: normalize(email),
        Password: password,
        UserAttributes: [
          { Name: 'email', Value: normalize(email) },
          { Name: 'preferred_username', Value: username.trim() },
        ],
      })
    },

    async confirmSignUp({ email, code }) {
      await call('ConfirmSignUp', { ClientId: clientId, Username: normalize(email), ConfirmationCode: code.trim() })
    },

    async resendCode(email) {
      await call('ResendConfirmationCode', { ClientId: clientId, Username: normalize(email) })
    },

    async signIn({ email, password }) {
      const result = await call<{ AuthenticationResult?: { IdToken: string } }>('InitiateAuth', {
        AuthFlow: 'USER_PASSWORD_AUTH',
        ClientId: clientId,
        AuthParameters: { USERNAME: normalize(email), PASSWORD: password },
      })
      const idToken = result.AuthenticationResult?.IdToken
      if (!idToken) throw new Error('Connexion incomplète : étape supplémentaire demandée par Cognito.')
      const session = sessionFromIdToken(idToken)
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(session))
      return session
    },

    async signOut() {
      sessionStorage.removeItem(SESSION_KEY)
    },

    currentSession() {
      try {
        const raw = sessionStorage.getItem(SESSION_KEY)
        if (!raw) return null
        const session = JSON.parse(raw) as Session
        return session.expiresAt > Date.now() ? session : null
      } catch {
        return null
      }
    },

    async forgotPassword(email) {
      await call('ForgotPassword', { ClientId: clientId, Username: normalize(email) })
    },

    async confirmForgotPassword({ email, code, newPassword }) {
      await call('ConfirmForgotPassword', {
        ClientId: clientId,
        Username: normalize(email),
        ConfirmationCode: code.trim(),
        Password: newPassword,
      })
    },
  }
}
