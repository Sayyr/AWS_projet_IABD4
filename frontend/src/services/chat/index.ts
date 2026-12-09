import { config, isMock } from '../../config'
import { createMockTransport } from '../mock/mockServer'
import { ChatClient } from './ChatClient'
import { createWebSocketTransport } from './transport'

/** Client unique de l'application. Le vrai API Gateway est utilisé dès que VITE_WS_URL est défini. */
export const chatClient = new ChatClient(isMock ? createMockTransport : createWebSocketTransport(config.wsUrl))

export { ChatClient }
