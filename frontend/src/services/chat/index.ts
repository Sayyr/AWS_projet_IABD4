import { config } from '../../config'
import { ChatClient } from './ChatClient'
import { createWebSocketTransport } from './transport'

/** Client unique de l'application, branché sur API Gateway. */
export const chatClient = new ChatClient(createWebSocketTransport(config.wsUrl))

export { ChatClient }
