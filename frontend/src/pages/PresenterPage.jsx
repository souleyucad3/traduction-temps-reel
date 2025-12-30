import { useState, useEffect, useRef, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { sessionAPI, translationAPI, presentationAPI } from '../services/api'
import echo from '../services/echo'
import { SUPPORTED_LANGUAGES, getLanguageName } from '../utils/helpers'
import { getErrorMessage } from '../utils/errorTranslations'
import { Mic, MicOff, Play, Pause, StopCircle, Users, Copy, Check, Monitor, ChevronLeft, Type, Trash2, Maximize2, Minimize2, Settings } from 'lucide-react'
import ColorPicker from '../components/ColorPicker'
import ConfirmModal from '../components/ConfirmModal'

function PresenterPage() {
  const navigate = useNavigate()
  const { user, loading: authLoading } = useAuth()
  
  const [step, setStep] = useState('setup') // setup, active
  const [session, setSession] = useState(null)
  const [loadingSession, setLoadingSession] = useState(true)
  const [pendingActiveSessions, setPendingActiveSessions] = useState([])
  const [showSessionModal, setShowSessionModal] = useState(false)
  const [isRecording, setIsRecording] = useState(false)
  const [isPaused, setIsPaused] = useState(false)
  const [finalizedPhrases, setFinalizedPhrases] = useState([])
  const [translationsWithIds, setTranslationsWithIds] = useState([])
  const [retryCount, setRetryCount] = useState(0)
  const [isNetworkError, setIsNetworkError] = useState(false)
  const [listeners, setListeners] = useState(0)
  const [copied, setCopied] = useState(false)
  const [recognitionReady, setRecognitionReady] = useState(false)
  const [showEndSessionModal, setShowEndSessionModal] = useState(false)
  const [showDeleteSessionModal, setShowDeleteSessionModal] = useState(false)
  
  const [presentationFontSize, setPresentationFontSize] = useState(() => {
    const saved = localStorage.getItem('presenter_presentationFontSize')
    const validSizes = [36, 40, 44, 48, 52, 56, 60, 64]
    if (saved) {
      const sizeMap = { 'small': 36, 'medium': 40, 'large': 44, 'xlarge': 48 }
      if (sizeMap[saved]) {
        return sizeMap[saved]
      }
      const parsed = parseInt(saved, 10)
      if (!isNaN(parsed)) {
        const closestSize = validSizes.reduce((prev, curr) => 
          Math.abs(curr - parsed) < Math.abs(prev - parsed) ? curr : prev
        )
        return closestSize
      }
    }
    return 52 // Valeur par défaut
  })
  const [textColor, setTextColor] = useState(() => {
    return localStorage.getItem('presenter_textColor') || '#FFFFFF' // blanc par défaut
  })
  const [textOnlyMode, setTextOnlyMode] = useState(false)
  const maxRecognitionRetries = 5
  const [formData, setFormData] = useState({
    presenter_name: '',
    title: '',
    source_language: 'fr',
  })

  const recognitionRef = useRef(null)
  const isRecordingRef = useRef(false)
  const sessionRef = useRef(null)
  const lastFinalResultTimeRef = useRef(null)
  const pauseStartTimeRef = useRef(null)

  // Fonction pour formater le texte complet avec ponctuation
  const formatTextWithPunctuation = (phrases) => {
    if (phrases.length === 0) return ''

    let result = ''
    
    phrases.forEach((phraseObj, index) => {
      const phraseText = typeof phraseObj === 'string' ? phraseObj : phraseObj.text
      const punctuation = typeof phraseObj === 'string' ? '' : (phraseObj.punctuation || '')
      
      let formatted = phraseText.trim()
      
      if (index === 0) {
        formatted = formatted.charAt(0).toUpperCase() + formatted.slice(1)
        result = formatted
        if (punctuation) {
          result += punctuation
        }
      } else {
        const prevPhraseObj = phrases[index - 1]
        const prevPunctuation = typeof prevPhraseObj === 'string' ? '' : (prevPhraseObj.punctuation || '')
        
        if (prevPunctuation === '.' || result.match(/\.\s*$/)) {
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
    
    return result
  }

  // Fonction pour parser le texte en phrases
  const parseTextToPhrases = (text) => {
    if (!text || text.trim().length === 0) return []

    const sentences = text.split(/([.!?]+\s*)/).filter(s => s.trim().length > 0)
    const phrases = []

    for (let i = 0; i < sentences.length; i += 2) {
      const textPart = sentences[i]?.trim()
      const punctuation = sentences[i + 1]?.trim() || ''

      if (textPart) {
        phrases.push({ text: textPart, punctuation: punctuation })
      }
    }
    return phrases
  }

  // Vérifier s'il existe une session active au chargement
  useEffect(() => {
    const checkActiveSession = async () => {
      if (authLoading) return
      
      if (!user) {
        setLoadingSession(false)
        return
      }

      try {
        const navigationType = performance.getEntriesByType('navigation')[0]?.type || 'navigate'
        const isRefresh = navigationType === 'reload'

        const response = await sessionAPI.getMyActiveSession()
        if (response.success && response.data) {
          const sessions = Array.isArray(response.data) ? response.data : [response.data]
          const activeSessions = sessions.filter(s => s.status === 'active')

          if (activeSessions.length > 0) {
            if (isRefresh) {
              const mostRecentSession = activeSessions[0]
              const sessionData = { success: true, data: mostRecentSession }
              setSession(sessionData)
              sessionRef.current = sessionData
              setListeners(mostRecentSession.connected_listeners || 0)
              setStep('active')
              
              setFormData({
                presenter_name: mostRecentSession.presenter_name || '',
                title: mostRecentSession.title || '',
                source_language: mostRecentSession.source_language || 'fr',
              })
            } else {
              setPendingActiveSessions(activeSessions)
              setShowSessionModal(true)
            }
          } else {
            setStep('setup')
          }
        } else {
          setStep('setup')
        }
      } catch (error) {
        if (error.response?.status === 404 || error.response?.status === 401) {
          console.debug('No active session found or not authenticated')
        } else {
          console.warn('Error loading active session:', error.message)
        }
        setStep('setup')
      } finally {
        setLoadingSession(false)
      }
    }

    checkActiveSession()
  }, [user, authLoading])

  useEffect(() => {
    const initRecognition = () => {
      if (!('webkitSpeechRecognition' in window || 'SpeechRecognition' in window)) {
        console.error('❌ Reconnaissance vocale non supportée par ce navigateur')
        setRecognitionReady(false)
        return
      }

      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition
      const r = new SpeechRecognition()
      r.continuous = true
      r.interimResults = true
      
      // 🎤 Mapping précis des langues vers les codes BCP-47 de la Web Speech API
      // Ceci garantit que SEULE la langue sélectionnée sera reconnue
      const speechLanguageMap = {
        'fr': 'fr-FR',      // Français (France)
        'en': 'en-US',      // Anglais (États-Unis)
        'ar': 'ar-SA',      // Arabe standard (Arabie Saoudite)
        'apc': 'ar-LB',     // Arabe libanais → code BCP-47 libanais
        'zh': 'zh-CN',      // Chinois mandarin (Chine)
        'fa': 'fa-IR',      // Farsi/Persan (Iran)
        'ur': 'ur-PK',      // Urdu (Pakistan)
      }
      r.lang = speechLanguageMap[formData.source_language] || formData.source_language
      
      console.log(`🎤 Reconnaissance vocale configurée pour: ${formData.source_language} → ${r.lang}`)
      console.log(`📢 La reconnaissance n'acceptera QUE la langue: ${r.lang}`)

      r.onresult = (event) => {
        let finalTranscript = ''
        const currentTime = Date.now()

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const transcript = event.results[i][0].transcript
          if (event.results[i].isFinal) {
            finalTranscript += transcript + ' '
            console.log('🎤 Résultat final détecté:', transcript)
          }
        }

        if (finalTranscript) {
          const trimmedPhrase = finalTranscript.trim()
          
          let pauseDuration = 0
          let punctuationMark = ''
          
          if (lastFinalResultTimeRef.current !== null) {
            pauseDuration = (currentTime - lastFinalResultTimeRef.current) / 1000
            
            if (pauseDuration >= 0.2 && pauseDuration <= 0.5) {
              punctuationMark = ','
            } else if (pauseDuration >= 0.8 && pauseDuration <= 1.9) {
              punctuationMark = '.'
            } else if (pauseDuration > 1.9) {
              punctuationMark = '.'
            }
          }
          
          lastFinalResultTimeRef.current = currentTime
          pauseStartTimeRef.current = null
          
          // 🔒 NE PAS AFFICHER IMMÉDIATEMENT - Attendre la validation du serveur
          if (sessionRef.current && trimmedPhrase && sessionRef.current.data?.status === 'active') {
            console.log('📤 Envoi de la traduction pour validation:', trimmedPhrase, 'pour la session:', sessionRef.current.data.code)
            
            // Envoyer au serveur SANS afficher
            translationAPI.create(sessionRef.current.data.code, {
              text: trimmedPhrase,
            })
            .then(response => {
              // ✅ Le serveur a accepté le texte - MAINTENANT on peut l'afficher
              console.log('✅ Traduction acceptée par le serveur:', response)
              
              if (response.data?.translation) {
                // Afficher le texte maintenant qu'il est validé
                setFinalizedPhrases(prev => {
                  return [...prev, { 
                    text: trimmedPhrase, 
                    punctuation: punctuationMark 
                  }]
                })
                
                setTranslationsWithIds(prev => [...prev, {
                  id: response.data.translation.id,
                  text: response.data.translation.original_text,
                  punctuation: punctuationMark,
                  sequence: response.data.translation.sequence,
                }])
              }
            })
            .catch(error => {
              // 🔒 Le serveur a rejeté le texte - NE JAMAIS L'AFFICHER
              if (error.response?.status === 422) {
                console.log(`🚫 Texte REJETÉ par le serveur - langue incorrecte: "${trimmedPhrase}"`)
                console.log(`   Message: ${error.response?.data?.message || 'Langue incorrecte'}`)
                // Ne rien faire - le texte n'a jamais été affiché
              } else {
                console.error('❌ Erreur lors de l\'envoi de la traduction:', error)
              }
            })
          }
        } else {
          if (lastFinalResultTimeRef.current !== null && pauseStartTimeRef.current === null) {
            pauseStartTimeRef.current = currentTime
          }
        }
      }

      r.onerror = (event) => {
        if (event.error === 'network') {
          setIsNetworkError(true)
          setRetryCount((c) => c + 1)
        } else if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          console.warn('Permission du microphone refusée')
          alert('Permission du microphone refusée. Veuillez autoriser l\'accès au microphone dans les paramètres de votre navigateur.')
          isRecordingRef.current = false
          setIsRecording(false)
          setRecognitionReady(false)
        } else if (event.error === 'audio-capture') {
          console.warn('Aucun microphone détecté')
          alert('Aucun microphone détecté. Veuillez connecter un microphone.')
          isRecordingRef.current = false
          setIsRecording(false)
          setRecognitionReady(false)
        } else if (event.error === 'no-speech') {
          if (isRecording) {
            setTimeout(() => {
              try { r.start() } catch (e) {}
            }, 200)
          }
        }
      }

      r.onend = () => {
        if (isRecordingRef.current && recognitionRef.current && sessionRef.current?.data.status === 'active') {
          setTimeout(() => {
            if (isRecordingRef.current && recognitionRef.current && sessionRef.current?.data.status === 'active') {
              try {
                recognitionRef.current.start()
              } catch (e) {}
            }
          }, 100)
        }
      }
      
      lastFinalResultTimeRef.current = null
      pauseStartTimeRef.current = null

      recognitionRef.current = r
      setRecognitionReady(true)
      console.debug('✓ Reconnaissance vocale initialisée avec la langue:', r.lang)
    }

    initRecognition()

    return () => {
      if (recognitionRef.current) {
        try { recognitionRef.current.stop() } catch (e) {}
      }
    }
  }, [formData.source_language])

  useEffect(() => {
    sessionRef.current = session
  }, [session])

  // Charger les traductions depuis l'API quand la session est chargée (après rafraîchissement)
  useEffect(() => {
    const loadTranslations = async () => {
      if (!session || !session.data || session.data.status !== 'active') return

      try {
        // Récupérer les traductions originales (sans langue cible pour avoir les textes originaux)
        const response = await sessionAPI.getTranslations(session.data.code, null, {
          limit: 100, // Charger assez de traductions pour avoir l'historique
          recent: true
        })

        if (response.success && response.data && response.data.length > 0) {
          // Convertir les traductions en phrases avec ponctuation
          const phrases = []
          const translations = response.data.sort((a, b) => a.sequence - b.sequence)
          
          translations.forEach((trans, index) => {
            let punctuation = ''
            
            // Déterminer la ponctuation basée sur la pause entre les traductions
            if (index > 0 && trans.created_at && translations[index - 1].created_at) {
              const prevTime = new Date(translations[index - 1].created_at).getTime()
              const currentTime = new Date(trans.created_at).getTime()
              const pauseDuration = (currentTime - prevTime) / 1000 // en secondes
              
              // Virgule (,) : 0,2 à 0,5 seconde
              // Point (.) : 0,8 à 1,9 seconde
              if (pauseDuration >= 0.2 && pauseDuration <= 0.5) {
                punctuation = ','
              } else if (pauseDuration >= 0.8 && pauseDuration <= 1.9) {
                punctuation = '.'
              } else if (pauseDuration > 1.9) {
                punctuation = '.'
              }
            }
            
            phrases.push({
              text: trans.original_text,
              punctuation: punctuation
            })
          })
          
          setFinalizedPhrases(phrases)
          
          // Mettre à jour translationsWithIds aussi
          const translationsWithIds = translations.map(trans => ({
            id: trans.id,
            text: trans.original_text,
            punctuation: '',
            sequence: trans.sequence,
          }))
          
          // Calculer la ponctuation pour translationsWithIds
          translationsWithIds.forEach((trans, index) => {
            if (index > 0 && translations[index].created_at && translations[index - 1].created_at) {
              const prevTime = new Date(translations[index - 1].created_at).getTime()
              const currentTime = new Date(translations[index].created_at).getTime()
              const pauseDuration = (currentTime - prevTime) / 1000
              
              if (pauseDuration >= 0.2 && pauseDuration <= 0.5) {
                trans.punctuation = ','
              } else if (pauseDuration >= 0.8) {
                trans.punctuation = '.'
              }
            }
          })
          
          setTranslationsWithIds(translationsWithIds)
          
          // Mettre à jour lastFinalResultTimeRef avec le timestamp de la dernière traduction
          // pour que la ponctuation continue à fonctionner correctement
          if (translations.length > 0 && translations[translations.length - 1].created_at) {
            lastFinalResultTimeRef.current = new Date(translations[translations.length - 1].created_at).getTime()
          }
        }
      } catch (error) {
        console.error('Erreur lors du chargement des traductions:', error)
      }
    }

    // Ne charger que si finalizedPhrases est vide (pour éviter de recharger inutilement)
    if (finalizedPhrases.length === 0) {
      loadTranslations()
    }
  }, [session, finalizedPhrases.length])

  // Sauvegarder presentationFontSize dans localStorage quand il change
  useEffect(() => {
    if (presentationFontSize) {
      localStorage.setItem('presenter_presentationFontSize', presentationFontSize)
    }
  }, [presentationFontSize])

  // Sauvegarder textColor dans localStorage quand il change
  useEffect(() => {
    if (textColor) {
      localStorage.setItem('presenter_textColor', textColor)
    }
  }, [textColor])

  useEffect(() => {
    if (session) {
      const channel = echo.channel(`session.${session.data.code}`)
      
      channel.listen('.ListenerJoined', (e) => {
        setListeners(e.listener_count)
      })
      
      channel.listen('.ListenerLeft', (e) => {
        setListeners(e.listener_count)
      })

      channel.listen('.SessionStatusChanged', (e) => {
        setSession(prev => {
          const updated = { ...prev, data: { ...prev.data, status: e.session.status } }
          if (sessionRef.current) {
            sessionRef.current.data.status = e.session.status
          }
          return updated
        })
        setIsPaused(e.session.status === 'paused')
      })

      return () => {
        channel.stopListening('.ListenerJoined')
        channel.stopListening('.ListenerLeft')
        channel.stopListening('.SessionStatusChanged')
        echo.leaveChannel(`session.${session.data.code}`)
      }
    }
  }, [session])

  const handleCreateSession = async (e) => {
    e.preventDefault()
    try {
      const response = await sessionAPI.create(formData)
      setSession(response)
      sessionRef.current = response
      setListeners(response.data.connected_listeners)
      setStep('active')
      console.log('✅ Session créée:', response.data.code)
    } catch (error) {
      console.error('Error creating session:', error)
      alert(getErrorMessage(error))
    }
  }

  const toggleRecording = async () => {
    if (!recognitionRef.current) {
      alert('La reconnaissance vocale n\'est pas supportée par votre navigateur')
      return
    }

    if (isRecording) {
      isRecordingRef.current = false
      recognitionRef.current.stop()
      setIsRecording(false)
    } else {
      if (sessionRef.current?.data.status === 'paused') {
        alert('La session est en pause. Veuillez reprendre la session avant de démarrer l\'enregistrement.')
        return
      }
      
      if (isPaused) {
        alert('La session est en pause. Veuillez reprendre la session avant de démarrer l\'enregistrement.')
        return
      }
      
      try {
        if (!sessionRef.current || !sessionRef.current.data) {
          alert('Aucune session active. Veuillez créer une session d\'abord.')
          return
        }
        
        await navigator.mediaDevices.getUserMedia({ audio: true })
        console.log('🎤 Permission microphone accordée, démarrage de la reconnaissance...')
        isRecordingRef.current = true
        recognitionRef.current.start()
        setIsRecording(true)
        setIsNetworkError(false)
        setRetryCount(0)
        console.log('✅ Enregistrement démarré pour la session:', sessionRef.current.data.code)
      } catch (error) {
        console.error('❌ Erreur permission microphone:', error)
        isRecordingRef.current = false
        alert('Permission du microphone refusée. Veuillez autoriser l\'accès au microphone dans les paramètres de votre navigateur.')
        setRecognitionReady(false)
      }
    }
  }

  const togglePause = async () => {
    if (!session) return

    const newStatus = isPaused ? 'active' : 'paused'
    try {
      await sessionAPI.updateStatus(session.data.code, newStatus)
      setIsPaused(newStatus === 'paused')
      if (sessionRef.current) {
        sessionRef.current.data.status = newStatus
      }
      
      if (newStatus === 'paused' && recognitionRef.current && isRecordingRef.current) {
        try {
          recognitionRef.current.stop()
          isRecordingRef.current = false
          setIsRecording(false)
        } catch (e) {
          console.error('Error stopping recognition:', e)
        }
      }
    } catch (error) {
      console.error('Error updating status:', error)
      alert('Erreur lors de la mise à jour du statut. Veuillez réessayer.')
    }
  }

  const handleResumeSession = (selectedSession) => {
    if (!selectedSession) return

    const sessionData = { success: true, data: selectedSession }
    setSession(sessionData)
    sessionRef.current = sessionData
    setListeners(selectedSession.connected_listeners || 0)
    setStep('active')
    
    setFormData({
      presenter_name: selectedSession.presenter_name || '',
      title: selectedSession.title || '',
      source_language: selectedSession.source_language || 'fr',
    })

    setShowSessionModal(false)
    setPendingActiveSessions([])
  }

  const handleCreateNewSession = () => {
    setShowSessionModal(false)
    setPendingActiveSessions([])
    setStep('setup')
    setFormData({
      presenter_name: '',
      title: '',
      source_language: 'fr',
    })
  }

  const handleEndSession = () => {
    if (!session) return
    setShowEndSessionModal(true)
  }

  const confirmEndSession = async () => {
    if (!session) return

    try {
      isRecordingRef.current = false
      if (recognitionRef.current) {
        recognitionRef.current.stop()
      }
      await sessionAPI.updateStatus(session.data.code, 'ended')
      navigate('/')
    } catch (error) {
      console.error('Error ending session:', error)
      alert('Erreur lors de la fin de la session. Veuillez réessayer.')
    }
  }

  const handleDeleteSession = () => {
    if (!session) return
    setShowDeleteSessionModal(true)
  }

  const confirmDeleteSession = async () => {
    if (!session) return

    try {
      isRecordingRef.current = false
      if (recognitionRef.current) {
        recognitionRef.current.stop()
      }
      await sessionAPI.delete(session.data.code)
      setSession(null)
      setStep('setup')
      setFinalizedPhrases([])
      setListeners(0)
      setIsRecording(false)
      setIsPaused(false)
      lastFinalResultTimeRef.current = null
      pauseStartTimeRef.current = null
      setFormData({
        presenter_name: '',
        title: '',
        source_language: 'fr',
      })
    } catch (error) {
      console.error('Error deleting session:', error)
      alert('Erreur lors de la suppression de la session. Veuillez réessayer.')
    }
  }

  const copyCode = () => {
    if (session) {
      navigator.clipboard.writeText(session.data.code)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
  }

  const openPresentation = () => {
    if (session) {
      const url = `/presentation/${session.data.code}`
      window.open(url, '_blank', 'fullscreen=yes')
    }
  }

  const handlePresentationFontSize = async (size) => {
    if (!session) return
    
    const fontSize = parseInt(size, 10)
    const validSizes = [36, 40, 44, 48, 52, 56, 60, 64]
    if (isNaN(fontSize) || !validSizes.includes(fontSize)) return
    
    setPresentationFontSize(fontSize)
    localStorage.setItem('presenter_presentationFontSize', fontSize.toString())
    
    presentationAPI.updateControls(session.data.code, {
      action: 'font_size',
      font_size: fontSize
    }).catch(error => {
      console.error('Error updating font size:', error)
    })
  }

  const handleTextEdit = async (e) => {
    if (isRecording) {
      alert("Vous ne pouvez pas modifier le texte pendant l'enregistrement vocal. Veuillez mettre en pause l'enregistrement d'abord.")
      e.target.innerText = formatTextWithPunctuation(finalizedPhrases.slice(-3))
      return
    }

    const newText = e.target.innerText
    const newPhrases = parseTextToPhrases(newText)
    const currentPhrases = finalizedPhrases.slice(-3)
    const displayedTranslations = translationsWithIds.slice(-3)
    
    for (let i = 0; i < newPhrases.length && i < displayedTranslations.length; i++) {
      const newPhrase = newPhrases[i]
      const currentPhrase = currentPhrases[i]
      const translation = displayedTranslations[i]
      
      if (translation && newPhrase.text.trim() !== (currentPhrase?.text || '').trim()) {
        try {
          await translationAPI.update(sessionRef.current.data.code, translation.id, {
            original_text: newPhrase.text.trim()
          })
          console.log(`✅ Traduction ${translation.id} mise à jour: "${newPhrase.text.trim()}"`)
          
          setTranslationsWithIds(prev => prev.map(t => 
            t.id === translation.id 
              ? { ...t, text: newPhrase.text.trim(), punctuation: newPhrase.punctuation }
              : t
          ))
        } catch (error) {
          console.error(`❌ Erreur lors de la mise à jour de la traduction ${translation.id}:`, error)
        }
      }
    }
    
    setFinalizedPhrases(prev => {
      const keptPhrases = prev.slice(0, -3)
      return [...keptPhrases, ...newPhrases]
    })
  }

  const fontSizeStyle = useMemo(() => {
    return { fontSize: `${presentationFontSize}px`, color: textColor }
  }, [presentationFontSize, textColor])

  // Modale de confirmation pour sessions actives
  const SessionModal = () => {
    if (!showSessionModal || pendingActiveSessions.length === 0) return null

    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black bg-opacity-50">
        <div className="card max-w-2xl w-full max-h-[90vh] overflow-y-auto">
          <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-4">
            {pendingActiveSessions.length === 1 ? 'Session active trouvée' : 'Sessions actives trouvées'}
          </h2>
          <p className="text-gray-600 dark:text-gray-300 mb-6">
            {pendingActiveSessions.length === 1 
              ? 'Vous avez une session de présentation active :'
              : `Vous avez ${pendingActiveSessions.length} sessions de présentation actives :`}
          </p>
          
          <div className="space-y-3 mb-6">
            {pendingActiveSessions.map((sessionItem) => (
              <div
                key={sessionItem.code}
                onClick={() => handleResumeSession(sessionItem)}
                className="bg-gray-50 dark:bg-gray-900 rounded-lg p-4 cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors border-2 border-transparent hover:border-primary-500"
              >
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <p className="font-semibold text-gray-900 dark:text-white mb-2">
                      {sessionItem.title}
                    </p>
                    <p className="text-sm text-gray-600 dark:text-gray-400 mb-1">
                      Présentateur: {sessionItem.presenter_name}
                    </p>
                    <p className="text-sm text-gray-600 dark:text-gray-400 mb-1">
                      Code: <span className="font-mono font-bold">{sessionItem.code}</span>
                    </p>
                    {sessionItem.connected_listeners !== undefined && (
                      <p className="text-sm text-gray-600 dark:text-gray-400">
                        {sessionItem.connected_listeners} auditeur{sessionItem.connected_listeners > 1 ? 's' : ''} connecté{sessionItem.connected_listeners > 1 ? 's' : ''}
                      </p>
                    )}
                  </div>
                  <div className="ml-4">
                    <span className="inline-flex items-center px-3 py-1 rounded-full text-sm font-medium bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-300">
                      Active
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <p className="text-gray-600 dark:text-gray-300 mb-6">
            Que souhaitez-vous faire ?
          </p>
          <div className="flex flex-col space-y-3">
            <button
              onClick={handleCreateNewSession}
              className="btn btn-primary w-full"
            >
              Créer une nouvelle session
            </button>
          </div>
        </div>
      </div>
    )
  }

  if (loadingSession || authLoading) {
    return (
      <>
        <SessionModal />
        <div className="min-h-screen flex items-center justify-center p-4">
          <div className="text-center">
            <div className="animate-spin rounded-full h-16 w-16 border-b-2 border-primary-600 mx-auto mb-4"></div>
            <p className="text-lg text-gray-600 dark:text-gray-300">
              Chargement de votre session...
            </p>
          </div>
        </div>
      </>
    )
  }

  if (step === 'setup') {
    return (
      <>
        <SessionModal />
        <div className="min-h-screen flex items-center justify-center p-4">
        <div className="card max-w-2xl w-full">
          <h1 className="text-3xl font-bold text-gray-900 dark:text-white mb-6">
            Créer une session de présentation
          </h1>

          <form onSubmit={handleCreateSession} className="space-y-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                Votre nom
              </label>
              <input
                type="text"
                value={formData.presenter_name}
                onChange={(e) => setFormData({ ...formData, presenter_name: e.target.value })}
                placeholder="Alioune Badara"
                required
                className="input w-full"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                Titre de la présentation
              </label>
              <input
                type="text"
                value={formData.title}
                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                placeholder="Conférence sur l'intelligence artificielle"
                required
                className="input w-full"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                Langue de la présentation
              </label>
              <select
                value={formData.source_language}
                onChange={(e) => setFormData({ ...formData, source_language: e.target.value })}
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
                Annuler
              </button>
              <button
                type="submit"
                className="btn btn-primary flex-1"
              >
                Créer la session
              </button>
            </div>
          </form>
        </div>
      </div>
      </>
    )
  }

  return (
    <>
      <SessionModal />
      <div className="min-h-screen p-4">
      <div className="w-full mx-auto">
        {!textOnlyMode && (
          <div className="card mb-6">
            <div className="flex items-center justify-between flex-wrap gap-4">
              <div>
                <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
                  {session?.data.title}
                </h1>
                <p className="text-gray-600 dark:text-gray-300">
                  Présentateur: {session?.data.presenter_name}
                </p>
              </div>

              <div className="flex items-center space-x-4">
                <div className="flex items-center space-x-2 text-gray-600 dark:text-gray-300">
                  <Users className="w-5 h-5" />
                  <span className="font-semibold">{listeners}</span>
                  <span>auditeur{listeners > 1 ? 's' : ''}</span>
                </div>

                <div className="flex items-center space-x-2">
                  <div className="bg-gray-100 dark:bg-gray-700 px-4 py-2 rounded-lg">
                    <span className="text-sm text-gray-600 dark:text-gray-300">Code:</span>
                    <span className="ml-2 text-2xl font-mono font-bold text-gray-900 dark:text-white">
                      {session?.data.code}
                    </span>
                  </div>
                  <button
                    onClick={copyCode}
                    className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors"
                    title="Copier le code"
                  >
                    {copied ? (
                      <Check className="w-5 h-5 text-green-500" />
                    ) : (
                      <Copy className="w-5 h-5 text-gray-600 dark:text-gray-300" />
                    )}
                  </button>
                </div>

                <button
                  onClick={openPresentation}
                  className="btn btn-primary flex items-center space-x-2"
                  title="Ouvrir le mode présentation"
                >
                  <Monitor className="w-5 h-5" />
                  <span>Mode Présentation</span>
                </button>

                <div className="flex items-center space-x-2">
                  <Settings className="w-5 h-5 text-gray-600 dark:text-gray-300" />
                  <span className="text-sm text-gray-600 dark:text-gray-300 whitespace-nowrap">Taille:</span>
                  <select
                    value={presentationFontSize}
                    onChange={(e) => handlePresentationFontSize(e.target.value)}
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
              </div>
            </div>
          </div>
        )}

        <div className="space-y-6">
          {!textOnlyMode && (
            <>
              <div className="card">
                <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-4">
                  Contrôles
                </h2>

                {!recognitionReady && (
                  <div className="bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg p-3 mb-4">
                    <p className="text-sm text-yellow-800 dark:text-yellow-200">
                      ⚠️ Reconnaissance vocale non disponible dans ce navigateur. Utilisez Chrome, Edge ou Safari.
                    </p>
                  </div>
                )}

                <div className="flex items-center justify-center space-x-4 mb-6">
                  <button
                    onClick={toggleRecording}
                    className={`p-8 rounded-full transition-all ${
                      isRecording
                        ? 'bg-red-500 hover:bg-red-600 animate-pulse-slow'
                        : 'bg-primary-500 hover:bg-primary-600'
                    }`}
                  >
                    {isRecording ? (
                      <MicOff className="w-12 h-12 text-white" />
                    ) : (
                      <Mic className="w-12 h-12 text-white" />
                    )}
                  </button>
                </div>

                <p className="text-center text-gray-600 dark:text-gray-300 mb-4">
                  {isRecording ? 'Enregistrement en cours...' : 'Cliquez pour commencer l\'enregistrement'}
                </p>

                <div className="flex space-x-4">
                  <button
                    onClick={togglePause}
                    disabled={!session}
                    className="btn btn-secondary flex-1 flex items-center justify-center space-x-2 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {isPaused ? (
                      <>
                        <Play className="w-5 h-5" />
                        <span>Reprendre</span>
                      </>
                    ) : (
                      <>
                        <Pause className="w-5 h-5" />
                        <span>Pause</span>
                      </>
                    )}
                  </button>
                  <button
                    onClick={handleEndSession}
                    className="btn bg-red-600 text-white hover:bg-red-700 flex-1 flex items-center justify-center space-x-2"
                  >
                    <StopCircle className="w-5 h-5" />
                    <span>Terminer</span>
                  </button>
                </div>

                <div className="mt-4 pt-4 border-t border-gray-200 dark:border-gray-700">
                  <button
                    onClick={handleDeleteSession}
                    className="btn bg-gray-600 text-white hover:bg-gray-700 w-full flex items-center justify-center space-x-2"
                    title="Supprimer définitivement cette session"
                  >
                    <Trash2 className="w-5 h-5" />
                    <span>Supprimer définitivement la session</span>
                  </button>
                </div>
              </div>
            </>
          )}

          <div className="card">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-semibold text-gray-900 dark:text-white">
                Texte en direct
              </h2>
              <div className="flex items-center space-x-4">
                <span className="text-sm text-gray-600 dark:text-gray-300">
                  {finalizedPhrases.length} phrase{finalizedPhrases.length > 1 ? 's' : ''}
                </span>
                {finalizedPhrases.length > 10 && (
                  <button
                    onClick={() => navigate(`/history/${session.data.code}`)}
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
            
            <div className="bg-gray-50 dark:bg-gray-900 rounded-lg p-4 min-h-[400px] max-h-[600px] overflow-y-auto">
              {isNetworkError && (
                <div className="bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg p-3 mb-4">
                  <p className="text-sm text-yellow-800 dark:text-yellow-200">
                    ⚠️ Problème réseau avec la reconnaissance vocale. Nous tentons de nous reconnecter automatiquement.
                  </p>
                </div>
              )}

              {finalizedPhrases.length === 0 ? (
                <p style={{ ...fontSizeStyle, opacity: 0.5 }}>
                  En attente de votre voix...
                </p>
              ) : (
                <div
                  contentEditable={!isRecording}
                  onBlur={handleTextEdit}
                  suppressContentEditableWarning={true}
                  onInput={(e) => {
                    if (isRecording) {
                      e.target.textContent = formatTextWithPunctuation(finalizedPhrases.slice(-3))
                      e.preventDefault()
                      return
                    }
                  }}
                  style={fontSizeStyle}
                  className="whitespace-pre-wrap outline-none focus:ring-2 focus:ring-primary-500 rounded p-2 min-h-[50px] cursor-text"
                >
                  {formatTextWithPunctuation(finalizedPhrases.slice(-3))}
                </div>
              )}
            </div>
          </div>

          {!textOnlyMode && (
            <div className="grid lg:grid-cols-3 gap-6">
              <div className="card">
                <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-4">
                  Informations
                </h2>
                <div className="space-y-3 text-sm">
                  <div>
                    <span className="text-gray-600 dark:text-gray-400">Langue:</span>
                    <span className="ml-2 font-semibold text-gray-900 dark:text-white">
                      {getLanguageName(session?.data.source_language)}
                    </span>
                  </div>
                  <div>
                    <span className="text-gray-600 dark:text-gray-400">Statut:</span>
                    <span className={`ml-2 font-semibold ${
                      isPaused ? 'text-yellow-600' : 'text-green-600'
                    }`}>
                      {isPaused ? 'En pause' : 'Active'}
                    </span>
                  </div>
                  <div>
                    <span className="text-gray-600 dark:text-gray-400">Auditeurs connectés:</span>
                    <span className="ml-2 font-semibold text-gray-900 dark:text-white">
                      {listeners}
                    </span>
                  </div>
                </div>
              </div>

              <div className="card">
                <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-4">
                  Contrôles Présentation
                </h2>
                <div className="space-y-4">
                  <div className="flex space-x-2">
                    <button
                      onClick={togglePause}
                      className="btn btn-secondary flex-1 flex items-center justify-center space-x-2"
                    >
                      {isPaused ? (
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

              <div className="card bg-blue-50 dark:bg-blue-900/20">
                <h3 className="font-semibold text-gray-900 dark:text-white mb-2">
                  💡 Conseils
                </h3>
                <ul className="text-sm text-gray-600 dark:text-gray-300 space-y-2">
                  <li>• Parlez clairement et à un rythme modéré</li>
                  <li>• Évitez les bruits de fond</li>
                  <li>• Faites des pauses entre les phrases</li>
                  <li>• Le code de session sera partagé avec vos auditeurs</li>
                </ul>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Modale de confirmation pour terminer la session */}
      <ConfirmModal
        isOpen={showEndSessionModal}
        onClose={() => setShowEndSessionModal(false)}
        onConfirm={confirmEndSession}
        title="Terminer la session"
        message="Êtes-vous sûr de vouloir terminer cette session ? Les auditeurs ne pourront plus recevoir de nouvelles traductions."
        confirmText="Terminer la session"
        cancelText="Annuler"
        variant="warning"
      />

      {/* Modale de confirmation pour supprimer la session */}
      <ConfirmModal
        isOpen={showDeleteSessionModal}
        onClose={() => setShowDeleteSessionModal(false)}
        onConfirm={confirmDeleteSession}
        title="Supprimer définitivement la session"
        message="Cette action est irréversible et supprimera toutes les données associées à cette session, y compris toutes les traductions. Êtes-vous absolument sûr de vouloir continuer ?"
        confirmText="Supprimer définitivement"
        cancelText="Annuler"
        variant="danger"
      />
    </div>
    </>
  )
}

export default PresenterPage

