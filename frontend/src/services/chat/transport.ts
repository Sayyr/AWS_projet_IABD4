/**
 * Transport minimal, de la forme d'un WebSocket. Le ChatClient ne connaît que
 * cette interface : on passe du mock au vrai API Gateway sans toucher au reste.
 */
export interface Transport {
  send(data: string): void
  close(): void
  onopen: (() => void) | null
  onmessage: ((data: string) => void) | null
  /** `clean` = fermeture volontaire (pas de reconnexion). */
  onclose: ((info: { code: number; clean: boolean }) => void) | null
}

export type TransportFactory = (idToken: string) => Transport

/** Transport réel : API Gateway WebSocket, JWT passé en query string ($connect). */
export function createWebSocketTransport(wsUrl: string): TransportFactory {
  return (idToken) => {
    const url = `${wsUrl}?token=${encodeURIComponent(idToken)}`
    const socket = new WebSocket(url)
    const transport: Transport = {
      send: (data) => socket.send(data),
      close: () => socket.close(1000),
      onopen: null,
      onmessage: null,
      onclose: null,
    }
    socket.onopen = () => transport.onopen?.()
    socket.onmessage = (ev) => transport.onmessage?.(String(ev.data))
    socket.onclose = (ev) => transport.onclose?.({ code: ev.code, clean: ev.code === 1000 })
    return transport
  }
}
