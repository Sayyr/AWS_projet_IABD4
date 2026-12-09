import type { Session, User } from '../../types/domain'
import { delay, randomId } from '../../lib/id'
import { AuthError, passwordProblems, type AuthService } from './AuthService'

/**
 * Auth simulée. Les comptes sont dans localStorage (partagés entre onglets), la session
 * dans sessionStorage (propre à chaque onglet) : deux onglets = deux utilisateurs pour la démo.
 * Le code de confirmation est toujours MOCK_CODE. Un compte démo est créé au premier chargement.
 */
export const MOCK_CODE = '123456'
export const DEMO_ACCOUNT = { email: 'demo@hodhod.dev', password: 'Hodhod2026', username: 'demo' }

const USERS_KEY = 'hodhod.mock.users'
const SESSION_KEY = 'hodhod.session'
const TOKEN_TTL_MS = 60 * 60 * 1000 // 1 h, comme l'idToken Cognito par défaut

interface StoredUser extends User {
  password: string
  confirmed: boolean
}

function loadUsers(): StoredUser[] {
  try {
    return JSON.parse(localStorage.getItem(USERS_KEY) ?? '[]') as StoredUser[]
  } catch {
    return []
  }
}

function saveUsers(users: StoredUser[]) {
  localStorage.setItem(USERS_KEY, JSON.stringify(users))
}

function ensureDemoAccount() {
  const users = loadUsers()
  if (!users.some((u) => u.email === DEMO_ACCOUNT.email)) {
    users.push({ ...DEMO_ACCOUNT, userId: 'demo-user', confirmed: true })
    saveUsers(users)
  }
}

function base64url(value: object): string {
  return btoa(JSON.stringify(value)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')
}

/** Faux JWT, de la même forme qu'un idToken Cognito (non signé). */
function fakeJwt(user: User, expiresAt: number): string {
  const header = base64url({ alg: 'none', typ: 'JWT' })
  const payload = base64url({
    sub: user.userId,
    email: user.email,
    'cognito:username': user.username,
    exp: Math.floor(expiresAt / 1000),
  })
  return `${header}.${payload}.mock`
}

function findUser(users: StoredUser[], email: string): StoredUser {
  const user = users.find((u) => u.email === email.trim().toLowerCase())
  if (!user) throw new AuthError('UserNotFoundException', 'Aucun compte avec cet e-mail.')
  return user
}

export function createMockAuth(): AuthService {
  ensureDemoAccount()

  return {
    async signUp({ username, email, password }) {
      await delay(400)
      const users = loadUsers()
      const normalized = email.trim().toLowerCase()
      if (users.some((u) => u.email === normalized)) {
        throw new AuthError('UsernameExistsException', 'Un compte existe déjà avec cet e-mail.')
      }
      const problems = passwordProblems(password)
      if (problems.length) {
        throw new AuthError('InvalidPasswordException', `Mot de passe trop faible : ${problems.join(', ')}.`)
      }
      users.push({ userId: randomId(), username: username.trim(), email: normalized, password, confirmed: false })
      saveUsers(users)
    },

    async confirmSignUp({ email, code }) {
      await delay(300)
      const users = loadUsers()
      const user = findUser(users, email)
      if (code.trim() !== MOCK_CODE) throw new AuthError('CodeMismatchException', 'Code de confirmation invalide.')
      user.confirmed = true
      saveUsers(users)
    },

    async resendCode(email) {
      await delay(300)
      findUser(loadUsers(), email)
    },

    async signIn({ email, password }) {
      await delay(450)
      const user = findUser(loadUsers(), email)
      if (user.password !== password) throw new AuthError('NotAuthorizedException', 'E-mail ou mot de passe incorrect.')
      if (!user.confirmed) throw new AuthError('UserNotConfirmedException', 'Compte non confirmé.')
      const expiresAt = Date.now() + TOKEN_TTL_MS
      const publicUser: User = { userId: user.userId, username: user.username, email: user.email }
      const session: Session = { user: publicUser, idToken: fakeJwt(publicUser, expiresAt), expiresAt }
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
      await delay(350)
      findUser(loadUsers(), email)
    },

    async confirmForgotPassword({ email, code, newPassword }) {
      await delay(350)
      const users = loadUsers()
      const user = findUser(users, email)
      if (code.trim() !== MOCK_CODE) throw new AuthError('CodeMismatchException', 'Code invalide.')
      const problems = passwordProblems(newPassword)
      if (problems.length) {
        throw new AuthError('InvalidPasswordException', `Mot de passe trop faible : ${problems.join(', ')}.`)
      }
      user.password = newPassword
      saveUsers(users)
    },
  }
}
