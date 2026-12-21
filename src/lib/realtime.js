import { apiUrl, getToken } from './api'

export function connectWorkspace(workspaceId, onEvent, onStatus = () => {}) {
  const token = getToken()
  const url = new URL('/ws', apiUrl)
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
  url.searchParams.set('workspaceId', workspaceId)
  url.searchParams.set('token', token || '')
  const socket = new WebSocket(url)
  socket.addEventListener('open', () => onStatus('connected'))
  socket.addEventListener('close', () => onStatus('offline'))
  socket.addEventListener('error', () => onStatus('offline'))
  socket.addEventListener('message', (event) => {
    try { onEvent(JSON.parse(event.data)) } catch { /* Ignore malformed frames. */ }
  })
  return {
    send: (event) => { if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(event)) },
    close: () => socket.close(),
  }
}
