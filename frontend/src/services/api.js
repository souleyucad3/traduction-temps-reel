import axios from 'axios'

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000/api'

// ⚡ OPTIMISATION: Client Axios avec timeouts agressifs pour réponses rapides
const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
    'Accept': 'application/json',
  },
  timeout: 5000, // ⚡ Timeout global 5 secondes
})

// Add token to requests if available
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('auth_token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

// Handle 401 errors (unauthorized)
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('auth_token')
      localStorage.removeItem('user')
      const currentPath = window.location.pathname
      if (!currentPath.includes('/login') && 
          !currentPath.includes('/register') && 
          !currentPath.includes('/presenter')) {
        window.location.href = '/login'
      }
    }
    return Promise.reject(error)
  }
)

// Session API
export const sessionAPI = {
  create: async (data) => {
    const response = await api.post('/sessions', data)
    return response.data
  },
  
  get: async (code) => {
    const response = await api.get(`/sessions/${code}`)
    return response.data
  },
  
  getMyActiveSession: async () => {
    const response = await api.get('/sessions/my/active')
    return response.data
  },
  
  getMySessions: async () => {
    const response = await api.get('/sessions/my/all')
    return response.data
  },
  
  updateStatus: async (code, status) => {
    const response = await api.patch(`/sessions/${code}/status`, { status })
    return response.data
  },
  
  delete: async (code) => {
    const response = await api.delete(`/sessions/${code}`)
    return response.data
  },
  
  getListeners: async (code) => {
    const response = await api.get(`/sessions/${code}/listeners`)
    return response.data
  },
  
  getTranslations: async (code, targetLanguage = null, options = {}) => {
    const params = {}
    if (targetLanguage) {
      params.target_language = targetLanguage
    }
    if (options.limit) {
      params.limit = options.limit
    }
    if (options.recent) {
      params.recent = true
    }
    const response = await api.get(`/sessions/${code}/translations`, { params })
    return response.data
  },
  
  getPresentationData: async (code) => {
    const response = await api.get(`/sessions/${code}/presentation`)
    return response.data
  },
  
  getActiveSession: async () => {
    const response = await api.get('/presentation')
    return response.data
  },
}

// ⚡ Translation API - OPTIMISÉ pour latence minimale
export const translationAPI = {
  // ⚡ Création ultra-rapide avec timeout court
  create: async (code, data) => {
    const response = await api.post(`/sessions/${code}/translations`, data, {
      timeout: 3000, // ⚡ 3 secondes max pour création
    })
    return response.data
  },
  
  // ⚡ Récupération avec timeout court
  get: async (code, translationId, targetLanguage) => {
    const response = await api.get(`/sessions/${code}/translations/${translationId}/${targetLanguage}`, {
      timeout: 2000, // ⚡ 2 secondes max pour récupération
    })
    return response.data
  },
  
  update: async (code, translationId, data) => {
    const response = await api.patch(`/sessions/${code}/translations/${translationId}`, data, {
      timeout: 3000, // ⚡ 3 secondes max pour mise à jour
    })
    return response.data
  },
  
  getRecent: async (code, targetLanguage, limit = 15) => {
    const response = await api.get(`/sessions/${code}/translations/recent/${targetLanguage}`, {
      params: { limit },
      timeout: 3000,
    })
    return response.data
  },
}

// Listener API
export const listenerAPI = {
  join: async (code, data) => {
    const response = await api.post(`/sessions/${code}/listeners/join`, data)
    return response.data
  },
  
  leave: async (code, socketId) => {
    const response = await api.post(`/sessions/${code}/listeners/leave`, { socket_id: socketId })
    return response.data
  },
  
  updateLanguage: async (code, socketId, targetLanguage) => {
    const response = await api.patch(`/sessions/${code}/listeners/language`, {
      socket_id: socketId,
      target_language: targetLanguage,
    })
    return response.data
  },
}

// Presentation API
export const presentationAPI = {
  getControls: async (code) => {
    const response = await api.get(`/sessions/${code}/presentation/controls`)
    return response.data
  },
  
  updateControls: async (code, controls) => {
    const response = await api.patch(`/sessions/${code}/presentation/controls`, controls)
    return response.data
  },
}

// Auth API
export const authAPI = {
  register: async (data) => {
    const response = await api.post('/auth/register', data)
    return response.data
  },
  
  login: async (data) => {
    const response = await api.post('/auth/login', data)
    return response.data
  },
  
  logout: async () => {
    const response = await api.post('/auth/logout')
    return response.data
  },
  
  getUser: async () => {
    const response = await api.get('/user')
    return response.data
  },
  
  googleLogin: () => {
    const redirectUrl = window.location.origin + '/auth/callback'
    window.location.href = `${import.meta.env.VITE_API_URL}/auth/google?redirect_url=${encodeURIComponent(redirectUrl)}`
  },
}

export default api
