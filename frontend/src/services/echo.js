import Echo from 'laravel-echo'
import Pusher from 'pusher-js'

window.Pusher = Pusher

// ⚡ OPTIMISATIONS WEBSOCKET POUR LATENCE MINIMALE
const echo = new Echo({
  broadcaster: 'reverb',
  key: import.meta.env.VITE_REVERB_APP_KEY || 'your-app-key',
  wsHost: import.meta.env.VITE_REVERB_HOST || 'localhost',
  wsPort: import.meta.env.VITE_REVERB_PORT || 8080,
  wssPort: import.meta.env.VITE_REVERB_PORT || 8080,
  forceTLS: (import.meta.env.VITE_REVERB_SCHEME || 'http') === 'https',
  enabledTransports: ['ws', 'wss'],
  disableStats: true,
  
  // ⚡ OPTIMISATIONS PUSHER pour connexion ultra-rapide
  cluster: 'mt1',
  activityTimeout: 120000,        // 2 minutes - réduit les reconnexions
  pongTimeout: 30000,             // 30 secondes pour pong
  unavailableTimeout: 10000,      // 10 secondes timeout
  
  // ⚡ Options Pusher avancées
  enableStats: false,
  authEndpoint: null,             // Pas d'auth pour channels publics
})

// ⚡ Connexion automatique immédiate
if (echo.connector && echo.connector.pusher) {
  const pusher = echo.connector.pusher
  
  // Gérer les erreurs silencieusement
  pusher.connection.bind('error', (err) => {
    if (err?.error?.data?.code !== 1006) {
      console.debug('WebSocket error:', err)
    }
  })

  pusher.connection.bind('unavailable', () => {
    console.debug('WebSocket unavailable')
  })

  pusher.connection.bind('failed', () => {
    console.debug('WebSocket failed')
  })
  
  // ⚡ Log de connexion réussie
  pusher.connection.bind('connected', () => {
    console.log('⚡ WebSocket connecté avec succès')
  })
  
  // ⚡ Reconnexion rapide
  pusher.connection.bind('disconnected', () => {
    console.debug('WebSocket déconnecté, tentative de reconnexion...')
  })
}

export default echo
