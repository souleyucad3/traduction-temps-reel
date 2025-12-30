import { useState, useEffect, useRef, useMemo, useCallback } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { sessionAPI, listenerAPI, translationAPI } from '../services/api'
import echo from '../services/echo'
import { SUPPORTED_LANGUAGES, getLanguageName, getLanguageFlag, formatTime } from '../utils/helpers'
import { getErrorMessage } from '../utils/errorTranslations'
import { Volume2, Settings, ArrowLeft, Loader, Pause, Play, Maximize2, Minimize2 } from 'lucide-react'
import ColorPicker from '../components/ColorPicker'

function ListenerPage() {
  const { code: urlCode } = useParams()
  const navigate = useNavigate()
  const [step, setStep] = useState(urlCode ? 'loading' : 'join')
  const [session, setSession] = useState(null)
  const [translations, setTranslations] = useState([])
  
  const getSavedLanguage = (sessionCode) => {
    if (!sessionCode) return 'en'
    const saved = localStorage.getItem(`listener_language_${sessionCode}`)
    return saved || 'en'
  }
  
  const [targetLanguage, setTargetLanguage] = useState(() => {
    return urlCode ? getSavedLanguage(urlCode) : 'en'
  })
  
  const [sessionCode, setSessionCode] = useState(urlCode || '')

  const [fontSize, setFontSize] = useState(() => {
    const saved = localStorage.getItem('listener_fontSize')
    const validSizes = [36, 40, 44, 48, 52, 56, 60, 64]
    if (saved) {
      const sizeMap = { 'small': 36, 'medium': 40, 'large': 44, 'xlarge': 48 }
      if (sizeMap[saved]) return sizeMap[saved]
      const parsed = parseInt(saved, 10)
      if (!isNaN(parsed)) {
        return validSizes.reduce((prev, curr) => 
          Math.abs(curr - parsed) < Math.abs(prev - parsed) ? curr : prev
        )
      }
    }
    return 52
  })
  
  const [textColor, setTextColor] = useState(() => {
    return localStorage.getItem('listener_textColor') || '#FFFFFF'
  })
  
  const [autoScroll, setAutoScroll] = useState(() => {
    const saved = localStorage.getItem('listener_autoScroll')
    return saved !== null ? saved === 'true' : true
  })
  
  const [error, setError] = useState(null)
  const [socketId, setSocketId] = useState(null)
  const [textOnlyMode, setTextOnlyMode] = useState(false)
  
  const translationsEndRef = useRef(null)
  const channelRef = useRef(null)
  const targetLanguageRef = useRef(targetLanguage)
  const lastSequenceRef = useRef(0)
  
  // ⚡ Refs pour éviter les re-renders inutiles
  const sessionRef = useRef(null)
  const isConnectedRef = useRef(false)
  
  useEffect(() => {
    targetLanguageRef.current = targetLanguage
  }, [targetLanguage])
  
  useEffect(() => {
    sessionRef.current = session
  }, [session])
  
  useEffect(() => {
    if (sessionCode && targetLanguage) {
      localStorage.setItem(`listener_language_${sessionCode}`, targetLanguage)
    }
  }, [targetLanguage, sessionCode])

  useEffect(() => {
    if (fontSize && typeof fontSize === 'number') {
      localStorage.setItem('listener_fontSize', fontSize.toString())
    }
  }, [fontSize])

  useEffect(() => {
    localStorage.setItem('listener_autoScroll', autoScroll.toString())
  }, [autoScroll])

  useEffect(() => {
    if (textColor) {
      localStorage.setItem('listener_textColor', textColor)
    }
  }, [textColor])

  useEffect(() => {
    if (urlCode) {
      loadSession(urlCode)
    }
  }, [urlCode])

  useEffect(() => {
    if (autoScroll && translationsEndRef.current) {
      translationsEndRef.current.scrollIntoView({ behavior: 'smooth' })
    }
  }, [translations, autoScroll])

  // ⚡ OPTIMISATION: Callback mémorisé pour ajouter une traduction
  const addTranslation = useCallback((translationData) => {
    setTranslations(prev => {
      // Vérifier les doublons
      const exists = prev.some(t => t.id === translationData.id || t.sequence === translationData.sequence)
      if (exists) {
        // Mettre à jour si existe déjà
        return prev.map(t => {
          if (t.id === translationData.id || t.sequence === translationData.sequence) {
            return { ...t, ...translationData }
          }
          return t
        }).sort((a, b) => a.sequence - b.sequence)
      }
      
      // Ajouter nouvelle traduction
      const updated = [...prev, translationData]
      const sorted = updated.sort((a, b) => a.sequence - b.sequence)
      lastSequenceRef.current = Math.max(...sorted.map(t => t.sequence))
      return sorted
    })
  }, [])

  // ⚡ OPTIMISATION: Handler WebSocket mémorisé
  const handleTranslationCreated = useCallback(async (e) => {
    console.log('⚡ TranslationCreated reçu:', e)
    
    const currentTargetLanguage = targetLanguageRef.current
    let translatedText = e.original_text
    let isTranslated = false
    
    // ⚡ INSTANT: Si la traduction est dans l'événement, l'afficher IMMÉDIATEMENT
    if (e.translations && e.translations[currentTargetLanguage]) {
      translatedText = e.translations[currentTargetLanguage]
      if (translatedText !== e.original_text) {
        isTranslated = true
        console.log('⚡ INSTANT: Traduction dans l\'événement')
      }
    }
    
    // Afficher immédiatement si traduit
    if (isTranslated) {
      addTranslation({
        id: e.id,
        original_text: e.original_text,
        translated_text: translatedText,
        isTranslated: true,
        source_language: e.source_language,
        target_language: currentTargetLanguage,
        sequence: e.sequence,
        created_at: e.created_at,
      })
      
      // Mesurer la latence
      if (e.broadcast_at) {
        const latency = Date.now() - new Date(e.broadcast_at).getTime()
        console.log(`⚡ Latence totale: ${latency}ms`)
      }
      return
    }
    
    // ⚡ FALLBACK RAPIDE: Récupérer depuis l'API (2 tentatives max, 500ms entre chaque)
    console.log('🔄 Récupération depuis l\'API...')
    const sessionCode = sessionRef.current?.code || urlCode
    
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const response = await translationAPI.get(sessionCode, e.id, currentTargetLanguage)
        if (response.data?.translated_text && response.data.translated_text !== e.original_text) {
          addTranslation({
            id: e.id,
            original_text: e.original_text,
            translated_text: response.data.translated_text,
            isTranslated: true,
            source_language: e.source_language,
            target_language: currentTargetLanguage,
            sequence: e.sequence,
            created_at: e.created_at,
          })
          console.log(`⚡ Traduction récupérée (tentative ${attempt + 1})`)
          return
        }
      } catch (err) {
        console.warn(`Tentative ${attempt + 1} échouée`)
      }
      
      if (attempt < 1) {
        await new Promise(r => setTimeout(r, 500)) // ⚡ 500ms au lieu de 1000ms
      }
    }
    
    console.log('⚠️ Traduction non disponible après 2 tentatives')
  }, [addTranslation, urlCode])

  // ⚡ OPTIMISATION: Handler mise à jour mémorisé
  const handleTranslationUpdated = useCallback(async (e) => {
    console.log('⚡ TranslationUpdated reçu:', e)
    
    const currentTargetLanguage = targetLanguageRef.current
    let translatedText = e.original_text
    let isTranslated = false
    
    // ⚡ Si traduction dans l'événement, mettre à jour immédiatement
    if (e.translations && e.translations[currentTargetLanguage]) {
      translatedText = e.translations[currentTargetLanguage]
      if (translatedText !== e.original_text) {
        isTranslated = true
      }
    }
    
    if (isTranslated) {
      setTranslations(prev => {
        const existingIndex = prev.findIndex(t => t.id === e.id || t.sequence === e.sequence)
        
        if (existingIndex !== -1) {
          const updated = [...prev]
          updated[existingIndex] = {
            ...updated[existingIndex],
            original_text: e.original_text,
            translated_text: translatedText,
            isTranslated: true,
            updated_at: e.updated_at,
          }
          return updated.sort((a, b) => a.sequence - b.sequence)
        } else {
          // Ajouter si n'existe pas
          return [...prev, {
            id: e.id,
            original_text: e.original_text,
            translated_text: translatedText,
            isTranslated: true,
            source_language: e.source_language,
            target_language: currentTargetLanguage,
            sequence: e.sequence,
            updated_at: e.updated_at,
          }].sort((a, b) => a.sequence - b.sequence)
        }
      })
      return
    }
    
    // Fallback API
    const sessionCode = sessionRef.current?.code || urlCode
    try {
      const response = await translationAPI.get(sessionCode, e.id, currentTargetLanguage)
      if (response.data?.translated_text && response.data.translated_text !== e.original_text) {
        setTranslations(prev => {
          const updated = prev.map(t => {
            if (t.id === e.id || t.sequence === e.sequence) {
              return {
                ...t,
                original_text: e.original_text,
                translated_text: response.data.translated_text,
                isTranslated: true,
                updated_at: e.updated_at,
              }
            }
            return t
          })
          return updated.sort((a, b) => a.sequence - b.sequence)
        })
      }
    } catch (err) {
      console.warn('Erreur récupération mise à jour:', err)
    }
  }, [urlCode])

  const loadSession = async (code) => {
    setStep('loading')
    setError(null)
    
    try {
      setFontSize(52)
      localStorage.setItem('listener_fontSize', '52')
      setTextColor('#FFFFFF')
      localStorage.setItem('listener_textColor', '#FFFFFF')
      
      const savedLanguage = getSavedLanguage(code)
      const languageToUse = savedLanguage !== targetLanguage ? savedLanguage : targetLanguage
      if (savedLanguage !== targetLanguage) {
        setTargetLanguage(savedLanguage)
        targetLanguageRef.current = savedLanguage
      }

      // ⚡ Charger session et traductions en parallèle
      console.log('📥 Chargement optimisé...')
      
      const [sessionResponse, transResponse] = await Promise.all([
        sessionAPI.get(code).catch(err => {
          console.warn('⚠️ Erreur session:', err)
          return null
        }),
        sessionAPI.getTranslations(code, languageToUse).catch(err => {
          console.warn('⚠️ Erreur traductions:', err)
          return { data: [] }
        })
      ])
      
      if (!sessionResponse?.data) {
        setSession({ code, status: 'active' })
        setStep('active')
        setupWebSocketAndJoin(code, languageToUse)
        return
      }
      
      if (sessionResponse.data.status === 'ended') {
        setError('Cette session est terminée')
        return
      }

      setSession(sessionResponse.data)
      
      // ⚡ Traiter les traductions
      const allTranslations = transResponse?.data || []
      const formattedTranslations = allTranslations
        .filter(trans => {
          const isTranslated = trans.translated_text !== null && 
                              trans.translated_text !== undefined && 
                              trans.translated_text !== trans.original_text
          return isTranslated
        })
        .map(trans => ({
          id: trans.id,
          original_text: trans.original_text,
          translated_text: trans.translated_text,
          isTranslated: true,
          source_language: trans.source_language,
          target_language: languageToUse,
          sequence: trans.sequence,
          created_at: trans.created_at,
        }))
        .sort((a, b) => a.sequence - b.sequence)
      
      setTranslations(formattedTranslations)
      
      if (formattedTranslations.length > 0) {
        lastSequenceRef.current = Math.max(...formattedTranslations.map(t => t.sequence))
      }
      
      setStep('active')
      setupWebSocketAndJoin(code, languageToUse)
      
    } catch (err) {
      console.error('Erreur chargement:', err)
      if (err.code === 'ERR_NETWORK' || err.code === 'ERR_CONNECTION_REFUSED') {
        setSession({ code, status: 'active' })
        setStep('active')
        setupWebSocketAndJoin(code, targetLanguage || 'en')
      } else {
        setError(getErrorMessage(err))
      }
    }
  }

  const setupWebSocketAndJoin = async (code, languageToUse) => {
    if (isConnectedRef.current) {
      console.log('⚠️ Déjà connecté, skip setup')
      return
    }
    
    try {
      // ⚡ Attente WebSocket optimisée (max 1 seconde)
      console.log('🔌 Connexion WebSocket...')
      let connectedSocketId = echo.socketId()
      let attempts = 0
      const maxAttempts = 10
      
      while (!connectedSocketId && attempts < maxAttempts) {
        await new Promise(resolve => setTimeout(resolve, 100))
        connectedSocketId = echo.socketId()
        attempts++
      }
      
      if (connectedSocketId) {
        console.log('✅ WebSocket connecté:', connectedSocketId)
      } else {
        console.warn('⚠️ Pas de socketId, utilisation d\'un ID temp')
        connectedSocketId = `temp_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
      }
      
      setSocketId(connectedSocketId)
      
      // Rejoindre la session
      try {
        await listenerAPI.join(code, {
          socket_id: connectedSocketId,
          target_language: languageToUse,
        })
        console.log('✅ Listener joint')
      } catch (joinError) {
        if (joinError.response?.status === 400 && joinError.response?.data?.message?.includes('Already connected')) {
          console.log('ℹ️ Déjà connecté')
        } else {
          console.warn('⚠️ Erreur join:', joinError.message)
        }
      }

      // ⚡ Setup WebSocket channel
      const channel = echo.channel(`session.${code}`)
      channelRef.current = channel
      
      channel.subscribed(() => {
        console.log('✅ Channel souscrit:', `session.${code}`)
        isConnectedRef.current = true
      })
      
      channel.error((error) => {
        console.error('❌ Erreur channel:', error)
      })
      
      // ⚡ Écouter les événements de traduction
      // Note: Le point (.) est requis pour les événements avec broadcastAs()
      channel.listen('.TranslationCreated', handleTranslationCreated)
      channel.listen('.TranslationUpdated', handleTranslationUpdated)
      
      // Écouter les changements de statut
      channel.listen('.SessionStatusChanged', (e) => {
        setSession(prev => ({ ...prev, status: e.session.status }))
        
        if (e.session.status === 'ended') {
          alert('La session a été terminée par le présentateur')
          setTimeout(() => navigate('/'), 2000)
        }
      })

    } catch (err) {
      console.error('Erreur WebSocket setup:', err)
    }
  }

  // Cleanup
  useEffect(() => {
    return () => {
      if (channelRef.current && sessionRef.current) {
        channelRef.current.stopListening('.TranslationCreated')
        channelRef.current.stopListening('.TranslationUpdated')
        channelRef.current.stopListening('.SessionStatusChanged')
        echo.leaveChannel(`session.${sessionRef.current.code}`)
      }
      isConnectedRef.current = false
    }
  }, [])

  const handleJoinSession = (e) => {
    e.preventDefault()
    if (sessionCode.trim()) {
      const code = sessionCode.toUpperCase()
      if (targetLanguage) {
        localStorage.setItem(`listener_language_${code}`, targetLanguage)
      }
      navigate(`/listener/${code}`)
      loadSession(code)
    }
  }

  const handleLanguageChange = async (newLanguage) => {
    if (!session || !socketId) return

    // Sauvegarder l'ancienne langue en cas d'erreur
    const oldLanguage = targetLanguage

    try {
      // ⚡ Mettre à jour la langue immédiatement pour que les nouvelles traductions WebSocket utilisent la bonne langue
      setTargetLanguage(newLanguage)
      targetLanguageRef.current = newLanguage
      
      // Mettre à jour la langue sur le serveur
      await listenerAPI.updateLanguage(session.code, socketId, newLanguage)
      
      // ⚡ Charger TOUTES les traductions existantes dans la nouvelle langue (pas seulement les 10 dernières)
      const response = await sessionAPI.getTranslations(session.code, newLanguage)
      
      if (response.success && response.data && response.data.length > 0) {
        const formattedTranslations = response.data
          .filter(trans => trans.translated_text && trans.translated_text !== trans.original_text)
          .map(trans => ({
            id: trans.id,
            original_text: trans.original_text,
            translated_text: trans.translated_text,
            isTranslated: true,
            source_language: trans.source_language,
            target_language: newLanguage,
            sequence: trans.sequence,
            created_at: trans.created_at,
          }))
          .sort((a, b) => a.sequence - b.sequence)
        
        setTranslations(formattedTranslations)
        
        if (formattedTranslations.length > 0) {
          lastSequenceRef.current = Math.max(...formattedTranslations.map(t => t.sequence))
        }
      } else {
        // Si aucune traduction n'est disponible, réinitialiser la liste
        setTranslations([])
        lastSequenceRef.current = 0
      }
    } catch (error) {
      console.error('Erreur changement langue:', error)
      // En cas d'erreur, restaurer l'ancienne langue
      setTargetLanguage(oldLanguage)
      targetLanguageRef.current = oldLanguage
    }
  }

  const handleTogglePause = async () => {
    if (!session) return

    const newStatus = session.status === 'paused' ? 'active' : 'paused'
    try {
      await sessionAPI.updateStatus(session.code, newStatus)
      setSession(prev => ({ ...prev, status: newStatus }))
    } catch (error) {
      console.error('Erreur mise à jour statut:', error)
    }
  }

  const handleLeave = async () => {
    if (session && socketId) {
      try {
        await listenerAPI.leave(session.code, socketId)
        
        if (channelRef.current) {
          channelRef.current.stopListening('.TranslationCreated')
          channelRef.current.stopListening('.TranslationUpdated')
          channelRef.current.stopListening('.SessionStatusChanged')
          echo.leaveChannel(`session.${session.code}`)
        }
        
        isConnectedRef.current = false
        navigate('/')
      } catch (error) {
        console.error('Erreur leave:', error)
        navigate('/')
      }
    } else {
      navigate('/')
    }
  }

  const fontSizeStyle = useMemo(() => {
    return { fontSize: `${fontSize}px`, color: textColor }
  }, [fontSize, textColor])

  const handleFontSizeChange = (value) => {
    const fontSizeValue = parseInt(value, 10)
    const validSizes = [36, 40, 44, 48, 52, 56, 60, 64]
    if (!isNaN(fontSizeValue) && validSizes.includes(fontSizeValue)) {
      setFontSize(fontSizeValue)
      localStorage.setItem('listener_fontSize', fontSizeValue.toString())
    }
  }

  // ⚡ Formatage optimisé avec mémoisation
  const formatTextWithPunctuation = useCallback((translationsList) => {
    if (translationsList.length === 0) return { text: '', untranslatedIndices: [] }

    let result = ''
    const untranslatedIndices = []
    
    translationsList.forEach((trans, index) => {
      const phraseText = trans.translated_text || trans.original_text || ''
      const isTranslated = trans.isTranslated !== undefined ? trans.isTranslated : (phraseText !== trans.original_text)
      
      if (!isTranslated) {
        untranslatedIndices.push(index)
      }
      
      let formatted = phraseText.trim()
      
      if (index === 0) {
        formatted = formatted.charAt(0).toUpperCase() + formatted.slice(1)
        result = formatted
      } else {
        const prevTrans = translationsList[index - 1]
        
        let punctuation = ''
        if (prevTrans.created_at && trans.created_at) {
          const prevTime = new Date(prevTrans.created_at).getTime()
          const currentTime = new Date(trans.created_at).getTime()
          const pauseDuration = (currentTime - prevTime) / 1000
          
          if (pauseDuration >= 0.2 && pauseDuration <= 0.5) {
            punctuation = ','
          } else if (pauseDuration >= 0.8) {
            punctuation = '.'
          }
        }
        
        if (result.match(/\.\s*$/)) {
          formatted = ' ' + formatted.charAt(0).toUpperCase() + formatted.slice(1)
        } else {
          formatted = ' ' + formatted.toLowerCase()
        }
        
        result += formatted
        
        if (punctuation) {
          result += punctuation
        }
      }
    })
    
    return { text: result, untranslatedIndices }
  }, [])

  // ⚡ Mémoiser le texte formaté
  const formattedText = useMemo(() => {
    const recentTranslations = translations.slice(-3)
    return formatTextWithPunctuation(recentTranslations)
  }, [translations, formatTextWithPunctuation])

  if (step === 'join') {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="card max-w-md w-full">
          <h1 className="text-3xl font-bold text-gray-900 dark:text-white mb-6">
            Rejoindre une session
          </h1>

          {error && (
            <div className="bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300 p-4 rounded-lg mb-4">
              {error}
            </div>
          )}

          <form onSubmit={handleJoinSession} className="space-y-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                Code de session
              </label>
              <input
                type="text"
                value={sessionCode}
                onChange={(e) => setSessionCode(e.target.value.toUpperCase())}
                placeholder="CODE SESSION"
                maxLength={6}
                required
                className="input w-full text-center text-3xl font-mono tracking-widest"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                Langue de traduction
              </label>
              <select
                value={targetLanguage}
                onChange={(e) => setTargetLanguage(e.target.value)}
                className="input w-full"
              >
                {Object.entries(SUPPORTED_LANGUAGES).map(([code, lang]) => (
                  <option key={code} value={code}>
                    {lang.flag} {lang.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex space-x-4">
              <button
                type="button"
                onClick={() => navigate('/')}
                className="btn btn-secondary flex-1"
              >
                Retour
              </button>
              <button
                type="submit"
                className="btn btn-primary flex-1"
              >
                Rejoindre
              </button>
            </div>
          </form>
        </div>
      </div>
    )
  }

  if (step === 'loading') {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="text-center">
          <Loader className="w-12 h-12 text-primary-600 animate-spin mx-auto mb-4" />
          <p className="text-lg text-gray-600 dark:text-gray-300">
            Connexion à la session...
          </p>
          {error && (
            <div className="mt-4 max-w-md mx-auto">
              <div className="bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300 p-4 rounded-lg">
                {error}
              </div>
              <button
                onClick={() => navigate('/')}
                className="btn btn-primary mt-4"
              >
                Retour à l'accueil
              </button>
            </div>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen p-4">
      <div className="w-full mx-auto">
        {/* Header */}
        {!textOnlyMode && (
          <div className="card mb-6">
            <div className="flex items-center justify-between flex-wrap gap-4">
              <div className="flex items-center space-x-4">
                <button
                  onClick={handleLeave}
                  className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors"
                >
                  <ArrowLeft className="w-6 h-6 text-gray-600 dark:text-gray-300" />
                </button>
                <div>
                  <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
                    {session?.title}
                  </h1>
                  <p className="text-gray-600 dark:text-gray-300">
                    Par {session?.presenter_name}
                  </p>
                </div>
              </div>

              <div className="flex items-center space-x-4">
                <div className="flex items-center space-x-2">
                  <span className="text-2xl">
                    {getLanguageFlag(targetLanguage)}
                  </span>
                  <select
                    value={targetLanguage}
                    onChange={(e) => handleLanguageChange(e.target.value)}
                    className="input py-1"
                  >
                    {Object.entries(SUPPORTED_LANGUAGES).map(([code, lang]) => (
                      <option key={code} value={code}>
                        {lang.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center space-x-2">
                  <Settings className="w-5 h-5 text-gray-600 dark:text-gray-300" />
                  <span className="text-sm text-gray-600 dark:text-gray-300 whitespace-nowrap">Taille:</span>
                  <select
                    value={fontSize}
                    onChange={(e) => handleFontSizeChange(e.target.value)}
                    className="input py-1 text-sm"
                    title="Taille du texte (px)"
                  >
                    {[36, 40, 44, 48, 52, 56, 60, 64].map((size) => (
                      <option key={size} value={size}>
                        {size}
                      </option>
                    ))}
                  </select>
                  <span className="text-sm text-gray-600 dark:text-gray-300">px</span>
                </div>

                <ColorPicker
                  value={textColor}
                  onChange={setTextColor}
                  label="Couleur du texte"
                />

                <label className="flex items-center space-x-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoScroll}
                    onChange={(e) => setAutoScroll(e.target.checked)}
                    className="w-4 h-4"
                  />
                  <span className="text-sm text-gray-600 dark:text-gray-300">
                    Défilement auto
                  </span>
                </label>

                <button
                  onClick={handleTogglePause}
                  className="btn btn-secondary flex items-center space-x-2"
                  title={session?.status === 'paused' ? 'Reprendre l\'enregistrement' : 'Mettre en pause l\'enregistrement'}
                >
                  {session?.status === 'paused' ? (
                    <>
                      <Play className="w-4 h-4" />
                      <span>Reprendre</span>
                    </>
                  ) : (
                    <>
                      <Pause className="w-4 h-4" />
                      <span>Pause</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Translations Display */}
        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-semibold text-gray-900 dark:text-white flex items-center space-x-2">
              <Volume2 className="w-6 h-6" />
              <span>Traduction en direct</span>
            </h2>
            <div className="flex items-center space-x-4">
              <span className="text-sm text-gray-600 dark:text-gray-300">
                {translations.length} message{translations.length > 1 ? 's' : ''}
              </span>
              {translations.length > 10 && (
                <button
                  onClick={() => navigate(`/history/${session.code}`)}
                  className="btn btn-secondary text-sm py-1 px-3"
                >
                  Voir l'historique complet
                </button>
              )}
              <button
                onClick={() => setTextOnlyMode(!textOnlyMode)}
                className="btn btn-secondary flex items-center space-x-2 text-sm py-1 px-3"
                title={textOnlyMode ? 'Afficher toutes les sections' : 'Masquer les autres sections'}
              >
                {textOnlyMode ? (
                  <>
                    <Minimize2 className="w-4 h-4" />
                    <span>Afficher tout</span>
                  </>
                ) : (
                  <>
                    <Maximize2 className="w-4 h-4" />
                    <span>Texte uniquement</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="bg-gray-50 dark:bg-gray-900 rounded-lg p-4 min-h-[600px] max-h-[800px] overflow-y-auto">
            {translations.length === 0 ? (
              <div className="text-center text-gray-500 dark:text-gray-400 py-12">
                <p className="text-lg">En attente de traductions...</p>
                <p className="text-sm mt-2">
                  Les traductions apparaîtront ici dès que le présentateur commencera à parler
                </p>
              </div>
            ) : (
              <div style={fontSizeStyle} className="text-gray-900 dark:text-white whitespace-pre-wrap leading-relaxed">
                <p key={translations.map(t => `${t.id}-${t.updated_at || t.created_at}`).join('-')}>
                  {formattedText.text}
                </p>
              </div>
            )}
            <div ref={translationsEndRef} />
          </div>
        </div>

        {/* Info Footer */}
        {!textOnlyMode && (
          <div className="mt-4 text-center text-sm text-gray-600 dark:text-gray-400">
            <p>
              Session: <span className="font-mono font-bold">{session?.code}</span>
              {' • '}
              Traduction de {getLanguageName(session?.source_language)} vers {getLanguageName(targetLanguage)}
            </p>
          </div>
        )}
      </div>
    </div>
  )
}

export default ListenerPage









