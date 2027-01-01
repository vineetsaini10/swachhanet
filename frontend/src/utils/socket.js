import { io } from 'socket.io-client'
import Cookies from 'js-cookie'

const SOCKET_URL = process.env.NEXT_PUBLIC_SOCKET_URL
  || process.env.NEXT_PUBLIC_API_URL?.replace(/\/api\/v1\/?$/, '')
  || 'http://localhost:5000'

// First part of each query key to refetch, by event family
const COMPLAINT_KEYS = ['auth-complaints', 'my-complaints', 'complaint', 'authority-dashboard', 'urgent-complaints']
const WORKER_KEYS = ['all-workers-v2', 'workers', 'workers-dashboard']
const REFRESH = {
  'complaint.created': COMPLAINT_KEYS,
  'complaint.updated': COMPLAINT_KEYS,
  'complaint.status_changed': [...COMPLAINT_KEYS, ...WORKER_KEYS],
  'complaint.assigned': [...COMPLAINT_KEYS, ...WORKER_KEYS],
  'worker.status_changed': WORKER_KEYS,
  'worker.location_updated': WORKER_KEYS,
  'notification.created': ['notifications', 'notif-count', 'dashboard-notifications'],
}

/** Opens the live connection for the signed-in user. Returns a function that closes it. */
export function connectRealtime(queryClient) {
  const socket = io(SOCKET_URL, {
    // A function, so every reconnect sends the current token and not the first one
    auth: cb => cb({ token: Cookies.get('accessToken') }),
    transports: ['websocket', 'polling'],
  })
  let retry

  Object.entries(REFRESH).forEach(([event, keys]) => {
    socket.on(event, () => keys.forEach(key => queryClient.invalidateQueries({ queryKey: [key] })))
  })
  // The server refused the token (it has probably expired). socket.io does not retry
  // this by itself; the next API call refreshes the cookie, so try again a little later.
  socket.on('connect_error', () => {
    if (!socket.active) {
      clearTimeout(retry)
      retry = setTimeout(() => socket.connect(), 15_000)
    }
  })

  return () => {
    clearTimeout(retry)
    socket.disconnect()
  }
}
