import { useState, useEffect, useRef } from 'react'
import { useParams } from 'react-router-dom'
import { sessionAPI, presentationAPI, translationAPI } from '../services/api'
import echo from '../services/echo'
import { SUPPORTED_LANGUAGES, getLanguageName } from '../utils/helpers'
import { getErrorMessage } from '../utils/errorTranslations'
import { Loader } from 'lucide-react'
import ColorPicker from '../components/ColorPicker'

function PresentationPage() {
  const { code: urlCode } = useParams()
  const [session, setSession] = useState(null)
  const [translations, setTranslations] = useState([])
  const [targetLanguage, setTargetLanguage] = useState(() => {
    return localStorage.getItem('presentation_targetLanguage') || 'en'
  })
  const [fontSize, setFontSize] = useState(() => {
    const saved = localStorage.getItem('presentation_fontSize')
    if (saved) {
      // Convertir les anciennes valeurs textuelles
      const sizeMap = { 'small': 30, 'medium': 36, 'large': 48, 'xlarge': 60 }
      if (sizeMap[saved]) {
        return sizeMap[saved]
      }
      const parsed = parseInt(saved, 10)
      if (!isNaN(parsed)) return parsed
    }
    return 48 // Valeur par défaut pour la page de présentation (équivalent à "large")
  })
  const [textColor, setTextColor] = useState(() => {
    return localStorage.getItem('presentation_textColor') || '#FFFFFF' // blanc par défaut
  })
  const [isPaused, setIsPaused] = useState(false)
  const [currentSequence, setCurrentSequence] = useState(null)
  const [loading, setLoading] = useState(true)
  const [changingLanguage, setChangingLanguage] = useState(false)
  const [error, setError] = useState(null)
  const [loadingBackground, setLoadingBackground] = useState(false)
  
  const translationsEndRef = useRef(null)
  const channelRef = useRef(null)
  const controlsCheckIntervalRef = useRef(null)
  const targetLanguageRef = useRef(targetLanguage)
  const loadingAllTranslationsRef = useRef(false)

  useEffect(() => {
    // Enter fullscreen on mount (silently handle errors - fullscreen requires user interaction)
    const enterFullscreen = () => {
      try {
        const elem = document.documentElement
        if (elem.requestFullscreen) {
          elem.requestFullscreen().catch(() => {
            // Fullscreen requires user gesture, ignore error silently
          })
        } else if (elem.webkitRequestFullscreen) {
          elem.webkitRequestFullscreen().catch(() => {})
        } else if (elem.msRequestFullscreen) {
          elem.msRequestFullscreen().catch(() => {})
        }
      } catch (err) {
        // Silently ignore fullscreen errors
      }
    }
    
    enterFullscreen()

    // Load session
    loadSession()

    // Check for controls updates periodically
    controlsCheckIntervalRef.current = setInterval(checkControls, 1000)

    return () => {
      if (channelRef.current) {
        channelRef.current.stopListening('.TranslationCreated')
        channelRef.current.stopListening('.TranslationUpdated')
        channelRef.current.stopListening('.SessionStatusChanged')
        echo.leaveChannel(`session.${session?.code}`)
      }
      if (controlsCheckIntervalRef.current) {
        clearInterval(controlsCheckIntervalRef.current)
      }
    }
  }, [])

  useEffect(() => {
    if (translationsEndRef.current) {
      translationsEndRef.current.scrollIntoView({ behavior: 'smooth' })
    }
  }, [translations])

  // Sauvegarder targetLanguage dans localStorage quand il change
  useEffect(() => {
    if (targetLanguage) {
      localStorage.setItem('presentation_targetLanguage', targetLanguage)
      targetLanguageRef.current = targetLanguage
    }
  }, [targetLanguage])

  // Sauvegarder fontSize dans localStorage quand il change
  useEffect(() => {
    if (fontSize && typeof fontSize === 'number') {
      localStorage.setItem('presentation_fontSize', fontSize.toString())
    }
  }, [fontSize])

  // Sauvegarder textColor dans localStorage quand il change
  useEffect(() => {
    if (textColor) {
      localStorage.setItem('presentation_textColor', textColor)
    }
  }, [textColor])

  const loadSession = async () => {
    setLoading(true)
    setError(null)
    
    try {
      let sessionCode = urlCode
      
      // If no code in URL, try to get active session
      if (!sessionCode) {
        try {
          const activeSessionResponse = await sessionAPI.getActiveSession()
          if (activeSessionResponse.success) {
            sessionCode = activeSessionResponse.data.code
          } else {
            setError('Aucune session active trouvée.')
            setLoading(false)
            return
          }
        } catch (err) {
          setError('Impossible de trouver une session active.')
          setLoading(false)
          return
        }
      }

      // Restaurer targetLanguage depuis localStorage
      const savedTargetLanguage = localStorage.getItem('presentation_targetLanguage')
      if (savedTargetLanguage) {
        setTargetLanguage(savedTargetLanguage)
        targetLanguageRef.current = savedTargetLanguage
      }

      // Restaurer fontSize depuis localStorage
      const savedFontSize = localStorage.getItem('presentation_fontSize')
      if (savedFontSize) {
        const sizeMap = { 'small': 30, 'medium': 36, 'large': 48, 'xlarge': 60 }
        if (sizeMap[savedFontSize]) {
          setFontSize(sizeMap[savedFontSize])
        } else {
          const parsed = parseInt(savedFontSize, 10)
          if (!isNaN(parsed)) {
            setFontSize(parsed)
          }
        }
      }

      // Load session and presentation data in parallel
      const [sessionResponse, presentationResponse] = await Promise.all([
        sessionAPI.get(sessionCode),
        sessionAPI.getPresentationData(sessionCode)
      ])

      if (!sessionResponse.success) {
        setError('Session introuvable.')
        setLoading(false)
        return
      }

      const sessionData = sessionResponse.data
      setSession(sessionData)

      // Déterminer la langue cible à utiliser
      let selectedTargetLanguage = savedTargetLanguage || targetLanguage
      
      // Si pas de langue sauvegardée, utiliser la première langue disponible depuis presentationResponse
      if (!savedTargetLanguage && presentationResponse.success && presentationResponse.data.translations.length > 0) {
        const firstTranslation = presentationResponse.data.translations[0]
        const availableLanguages = Object.keys(firstTranslation.translations || {})
        if (availableLanguages.length > 0) {
          selectedTargetLanguage = availableLanguages[0]
          setTargetLanguage(selectedTargetLanguage)
          targetLanguageRef.current = selectedTargetLanguage
        }
      }

      // Charger d'abord les 10 dernières traductions pour un chargement rapide
      const recentTranslationsResponse = await sessionAPI.getTranslations(sessionCode, selectedTargetLanguage, {
        limit: 10,
        recent: true
      })

      if (recentTranslationsResponse.success && recentTranslationsResponse.data.length > 0) {
        // Séparer les traductions déjà traduites de celles qui ne le sont pas
        const cachedTranslations = []
        const uncachedTranslations = []

        recentTranslationsResponse.data.forEach(trans => {
          const isTranslated = trans.translated_text !== null && 
                              trans.translated_text !== undefined && 
                              trans.translated_text !== trans.original_text

          if (isTranslated) {
            cachedTranslations.push({
              id: trans.id,
              original_text: trans.original_text,
              translated_text: trans.translated_text,
              source_language: trans.source_language,
              target_language: selectedTargetLanguage,
              sequence: trans.sequence,
              created_at: trans.created_at,
            })
          } else {
            uncachedTranslations.push(trans)
          }
        })

        // Afficher immédiatement les traductions en cache
        const sortedCached = cachedTranslations.sort((a, b) => a.sequence - b.sequence)
        setTranslations(sortedCached)
        setLoading(false) // Afficher l'interface immédiatement

        // Générer les traductions manquantes en arrière-plan avec retry (non bloquant)
        if (uncachedTranslations.length > 0) {
          console.log(`🔄 Génération de ${uncachedTranslations.length} traduction(s) manquante(s) en arrière-plan...`)
          
          // Lancer le retry en arrière-plan sans bloquer
          ;(async () => {
            let retryCount = 0
            const maxRetries = 10
            let remaining = [...uncachedTranslations]
            
            while (retryCount < maxRetries && remaining.length > 0) {
              const results = await Promise.all(
                remaining.map(async (trans) => {
                  try {
                    const translationResponse = await translationAPI.get(sessionCode, trans.id, selectedTargetLanguage)
                    const translatedText = translationResponse.data?.translated_text
                    const isTranslated = translatedText && translatedText !== trans.original_text
                    
                    if (isTranslated) {
                      return {
                        success: true,
                        translation: {
                          id: trans.id,
                          original_text: trans.original_text,
                          translated_text: translatedText,
                          source_language: trans.source_language,
                          target_language: selectedTargetLanguage,
                          sequence: trans.sequence,
                          created_at: trans.created_at,
                        }
                      }
                    } else {
                      return { success: false, translation: trans }
                    }
                  } catch (error) {
                    console.error(`Erreur lors de la récupération de la traduction ${trans.id}:`, error)
                    return { success: false, translation: trans }
                  }
                })
              )
              
              // Séparer les succès des échecs
              const successful = results.filter(r => r.success).map(r => r.translation)
              const failed = results.filter(r => !r.success).map(r => r.translation)
              
              // Ajouter les traductions réussies à la liste
              if (successful.length > 0) {
                setTranslations(prev => {
                  const combined = [...prev, ...successful]
                  return combined.sort((a, b) => a.sequence - b.sequence)
                })
              }
              
              remaining = failed
              
              // Si toutes sont traduites, sortir de la boucle
              if (failed.length === 0) {
                break
              }
              
              retryCount++
              // Attendre avant de réessayer (1 seconde entre chaque tentative pour être plus rapide)
              if (retryCount < maxRetries) {
                await new Promise(resolve => setTimeout(resolve, 1000))
              }
            }
          })()
        }

        // Charger le reste en arrière-plan si nécessaire
        const total = recentTranslationsResponse.total || 0
        if (total > 10) {
          loadAllTranslationsInBackground(sessionCode, selectedTargetLanguage, sortedCached)
        }
      } else {
        // Aucune traduction récente, utiliser les données de presentationResponse comme fallback
        if (presentationResponse.success && presentationResponse.data.translations.length > 0) {
          const allTrans = presentationResponse.data.translations
          const cachedTranslations = []
          const uncachedTranslations = []

          allTrans.forEach(trans => {
            const translatedText = trans.translations[selectedTargetLanguage]
            const isTranslated = translatedText && translatedText !== trans.original_text

            if (isTranslated) {
              cachedTranslations.push({
                id: trans.id,
                original_text: trans.original_text,
                translated_text: translatedText,
                source_language: trans.source_language,
                target_language: selectedTargetLanguage,
                sequence: trans.sequence,
                created_at: trans.created_at,
              })
            } else {
              uncachedTranslations.push({
                id: trans.id,
                original_text: trans.original_text,
                source_language: trans.source_language,
                sequence: trans.sequence,
                created_at: trans.created_at,
              })
            }
          })

          // Afficher immédiatement les traductions en cache
          const sortedCached = cachedTranslations.sort((a, b) => a.sequence - b.sequence)
          setTranslations(sortedCached)
          setLoading(false)

          // Générer les traductions manquantes en arrière-plan avec retry (non bloquant)
          if (uncachedTranslations.length > 0) {
            console.log(`🔄 Génération de ${uncachedTranslations.length} traduction(s) manquante(s) en arrière-plan...`)
            
            // Lancer le retry en arrière-plan sans bloquer
            ;(async () => {
              let retryCount = 0
              const maxRetries = 10
              let remaining = [...uncachedTranslations]
              
              while (retryCount < maxRetries && remaining.length > 0) {
                const results = await Promise.all(
                  remaining.map(async (trans) => {
                    try {
                      const translationResponse = await translationAPI.get(sessionCode, trans.id, selectedTargetLanguage)
                      const translatedText = translationResponse.data?.translated_text
                      const isTranslated = translatedText && translatedText !== trans.original_text
                      
                      if (isTranslated) {
                        return {
                          success: true,
                          translation: {
                            id: trans.id,
                            original_text: trans.original_text,
                            translated_text: translatedText,
                            source_language: trans.source_language,
                            target_language: selectedTargetLanguage,
                            sequence: trans.sequence,
                            created_at: trans.created_at,
                          }
                        }
                      } else {
                        return { success: false, translation: trans }
                      }
                    } catch (error) {
                      console.error(`Erreur lors de la récupération de la traduction ${trans.id}:`, error)
                      return { success: false, translation: trans }
                    }
                  })
                )
                
                // Séparer les succès des échecs
                const successful = results.filter(r => r.success).map(r => r.translation)
                const failed = results.filter(r => !r.success).map(r => r.translation)
                
                // Ajouter les traductions réussies à la liste
                if (successful.length > 0) {
                  setTranslations(prev => {
                    const combined = [...prev, ...successful]
                    return combined.sort((a, b) => a.sequence - b.sequence)
                  })
                }
                
                remaining = failed
                
                // Si toutes sont traduites, sortir de la boucle
                if (failed.length === 0) {
                  break
                }
                
                retryCount++
                // Attendre avant de réessayer (1 seconde entre chaque tentative pour être plus rapide)
                if (retryCount < maxRetries) {
                  await new Promise(resolve => setTimeout(resolve, 1000))
                }
              }
            })()
          }
        } else {
          setLoading(false)
        }
      }

      // Restaurer currentSequence depuis les contrôles au chargement initial
      try {
        const controlsResponse = await presentationAPI.getControls(sessionCode)
        if (controlsResponse.success && controlsResponse.data.current_sequence !== null) {
          setCurrentSequence(controlsResponse.data.current_sequence)
        }
      } catch (err) {
        console.error('Error loading initial controls:', err)
      }

      // Subscribe to translation events
      const channel = echo.channel(`session.${sessionCode}`)
      channelRef.current = channel
      
      channel.listen('.TranslationCreated', async (e) => {
        // Utiliser la langue cible actuelle
        const currentTargetLang = targetLanguageRef.current
        
        // Attendre que la traduction soit prête dans la langue cible
        let translatedText = null
        let attempts = 0
        const maxAttempts = 10 // Maximum 10 tentatives (5 secondes)
        
        // Vérifier d'abord si la traduction est dans l'événement
        if (e.translations && e.translations[currentTargetLang]) {
          translatedText = e.translations[currentTargetLang]
          // Vérifier que la traduction est valide (différente du texte original)
          if (translatedText === e.original_text) {
            translatedText = null // Forcer la récupération depuis l'API
          }
        }
        
        // Si pas de traduction valide dans l'événement, récupérer depuis l'API
        // Attendre que la traduction soit prête (polling avec retry)
        while (!translatedText && attempts < maxAttempts) {
          try {
            const translationResponse = await translationAPI.get(sessionCode, e.id, currentTargetLang)
            if (translationResponse.data?.translated_text) {
              const apiTranslatedText = translationResponse.data.translated_text
              // Vérifier que la traduction est valide
              if (apiTranslatedText !== e.original_text) {
                translatedText = apiTranslatedText
                break
              }
            }
          } catch (error) {
            console.error('Error fetching translation:', error)
          }
          
          // Attendre 1 seconde avant de réessayer (plus rapide)
          await new Promise(resolve => setTimeout(resolve, 1000))
          attempts++
        }
        
        // Ajouter la traduction à la liste SEULEMENT si elle est traduite
        if (translatedText && translatedText !== e.original_text) {
          setTranslations(prev => {
            // Vérifier si cette traduction existe déjà pour éviter les doublons
            const exists = prev.some(t => t.id === e.id || t.sequence === e.sequence)
            if (exists) {
              return prev
            }
            
            const newTranslations = [...prev, {
              id: e.id,
              original_text: e.original_text,
              translated_text: translatedText,
              source_language: e.source_language,
              target_language: currentTargetLang,
              sequence: e.sequence,
              created_at: e.created_at,
            }]
            
            // Trier par sequence
            return newTranslations.sort((a, b) => a.sequence - b.sequence)
          })
        } else {
          console.log('⏳ Traduction pas encore disponible pour', e.id, ', sera réessayée ultérieurement')
        }
      })

      // Écouter les mises à jour de traduction (MÊME LOGIQUE QUE TranslationCreated)
      channel.listen('.TranslationUpdated', async (e) => {
        console.log('📨 Événement TranslationUpdated reçu sur PresentationPage:', e)
        
        const currentTargetLang = targetLanguageRef.current
        
        // Récupérer la traduction dans la langue cible (MÊME LOGIQUE QUE TranslationCreated)
        let translatedText = null
        let attempts = 0
        const maxAttempts = 10 // Maximum 10 tentatives (10 secondes)
        
        // Vérifier d'abord si la traduction est dans l'événement
        if (e.translations && e.translations[currentTargetLang]) {
          translatedText = e.translations[currentTargetLang]
          // Vérifier que la traduction est valide (différente du texte original)
          if (translatedText === e.original_text) {
            translatedText = null // Forcer la récupération depuis l'API
          }
        }
        
        // Si pas de traduction valide dans l'événement, récupérer depuis l'API
        // Attendre que la traduction soit prête (polling avec retry)
        while (!translatedText && attempts < maxAttempts) {
          try {
            const translationResponse = await translationAPI.get(sessionCode, e.id, currentTargetLang)
            if (translationResponse.data?.translated_text) {
              const apiTranslatedText = translationResponse.data.translated_text
              // Vérifier que la traduction est valide
              if (apiTranslatedText !== e.original_text) {
                translatedText = apiTranslatedText
                break
              }
            }
          } catch (error) {
            console.error('Error fetching translation:', error)
          }
          
          // Attendre 1 seconde avant de réessayer
          await new Promise(resolve => setTimeout(resolve, 1000))
          attempts++
        }
        
        // Mettre à jour la traduction existante SEULEMENT si elle est traduite
        if (translatedText && translatedText !== e.original_text) {
          setTranslations(prev => {
            // Trouver l'index de la traduction existante
            const existingIndex = prev.findIndex(t => t.id === e.id || t.sequence === e.sequence)
            
            if (existingIndex !== -1) {
              // Mettre à jour la traduction existante
              return prev.map((t, index) => {
                if (index === existingIndex) {
                  return {
                    ...t,
                    id: e.id,
                    original_text: e.original_text,
                    translated_text: translatedText,
                    source_language: e.source_language,
                    sequence: e.sequence,
                    updated_at: e.updated_at,
                  }
                }
                return t
              }).sort((a, b) => a.sequence - b.sequence)
            }
            
            // Si la traduction n'existe pas encore, l'ajouter
            const newTranslation = {
              id: e.id,
              original_text: e.original_text,
              translated_text: translatedText,
              source_language: e.source_language,
              target_language: currentTargetLang,
              sequence: e.sequence,
              updated_at: e.updated_at,
            }
            
            const updated = [...prev, newTranslation]
            return updated.sort((a, b) => a.sequence - b.sequence)
          })
        } else {
          console.log('⏳ Traduction mise à jour pas encore disponible pour', e.id, ', sera réessayée ultérieurement')
        }
      })

      channel.listen('.SessionStatusChanged', (e) => {
        setSession(prev => ({ ...prev, status: e.session.status }))
        setIsPaused(e.session.status === 'paused')
      })

    } catch (err) {
      console.error('Error loading session:', err)
      setError(getErrorMessage(err))
      setLoading(false)
    }
  }

  const loadAllTranslationsInBackground = async (sessionCode, language, existingTranslations = []) => {
    if (loadingAllTranslationsRef.current) return // Éviter les chargements multiples
    
    loadingAllTranslationsRef.current = true
    setLoadingBackground(true)
    
    try {
      // Charger toutes les traductions
      const allTranslationsResponse = await sessionAPI.getTranslations(sessionCode, language)
      
      if (allTranslationsResponse.success && allTranslationsResponse.data.length > 0) {
        // Séparer les traductions déjà traduites de celles qui ne le sont pas
        const cachedTranslations = []
        const uncachedTranslations = []

        allTranslationsResponse.data.forEach(trans => {
          const isTranslated = trans.translated_text !== null && 
                              trans.translated_text !== undefined && 
                              trans.translated_text !== trans.original_text

          if (isTranslated) {
            cachedTranslations.push({
              id: trans.id,
              original_text: trans.original_text,
              translated_text: trans.translated_text,
              source_language: trans.source_language,
              target_language: language,
              sequence: trans.sequence,
              created_at: trans.created_at,
            })
          } else {
            uncachedTranslations.push(trans)
          }
        })

        // Ajouter immédiatement les traductions en cache
        if (cachedTranslations.length > 0) {
          setTranslations(prev => {
            const existingIds = prev.map(t => t.id)
            const newTranslations = cachedTranslations.filter(t => !existingIds.includes(t.id))
            const combined = [...prev, ...newTranslations]
            return combined.sort((a, b) => a.sequence - b.sequence)
          })
        }

        // Générer les traductions manquantes en arrière-plan avec retry
        if (uncachedTranslations.length > 0) {
          let retryCount = 0
          const maxRetries = 10
          let remaining = [...uncachedTranslations]
          
          while (retryCount < maxRetries && remaining.length > 0) {
            const results = await Promise.all(
              remaining.map(async (trans) => {
                try {
                  const translationResponse = await translationAPI.get(sessionCode, trans.id, language)
                  const translatedText = translationResponse.data?.translated_text
                  const isTranslated = translatedText && translatedText !== trans.original_text
                  
                  if (isTranslated) {
                    return {
                      success: true,
                      translation: {
                        id: trans.id,
                        original_text: trans.original_text,
                        translated_text: translatedText,
                        source_language: trans.source_language,
                        target_language: language,
                        sequence: trans.sequence,
                        created_at: trans.created_at,
                      }
                    }
                  } else {
                    return { success: false, translation: trans }
                  }
                } catch (error) {
                  console.error(`Erreur lors de la récupération de la traduction ${trans.id}:`, error)
                  return { success: false, translation: trans }
                }
              })
            )
            
            // Séparer les succès des échecs
            const successful = results.filter(r => r.success).map(r => r.translation)
            const failed = results.filter(r => !r.success).map(r => r.translation)
            
            // Ajouter les traductions réussies à la liste
            if (successful.length > 0) {
              setTranslations(prev => {
                const existingIds = prev.map(t => t.id)
                const newTranslations = successful.filter(t => !existingIds.includes(t.id))
                const combined = [...prev, ...newTranslations]
                return combined.sort((a, b) => a.sequence - b.sequence)
              })
            }
            
            remaining = failed
            
            // Si toutes sont traduites, sortir de la boucle
            if (failed.length === 0) {
              break
            }
            
            retryCount++
            // Attendre avant de réessayer (1 seconde entre chaque tentative pour être plus rapide)
            if (retryCount < maxRetries) {
              await new Promise(resolve => setTimeout(resolve, 1000))
            }
          }
        }
      }
    } catch (err) {
      console.error('Error loading all translations in background:', err)
    } finally {
      setLoadingBackground(false)
      loadingAllTranslationsRef.current = false
    }
  }

  const handleLanguageChange = async (newLanguage) => {
    if (!session || changingLanguage) return
    
    setChangingLanguage(true)
    setTargetLanguage(newLanguage)
    targetLanguageRef.current = newLanguage
    
    try {
      // Charger les 10 dernières traductions dans la nouvelle langue
      const recentTranslationsResponse = await sessionAPI.getTranslations(session.code, newLanguage, {
        limit: 10,
        recent: true
      })

      if (recentTranslationsResponse.success && recentTranslationsResponse.data.length > 0) {
        // Séparer les traductions déjà traduites de celles qui ne le sont pas
        const cachedTranslations = []
        const uncachedTranslations = []

        recentTranslationsResponse.data.forEach(trans => {
          const isTranslated = trans.translated_text !== null && 
                              trans.translated_text !== undefined && 
                              trans.translated_text !== trans.original_text

          if (isTranslated) {
            cachedTranslations.push({
              id: trans.id,
              original_text: trans.original_text,
              translated_text: trans.translated_text,
              source_language: trans.source_language,
              target_language: newLanguage,
              sequence: trans.sequence,
              created_at: trans.created_at,
            })
          } else {
            uncachedTranslations.push(trans)
          }
        })

        // Afficher immédiatement les traductions en cache
        const sortedCached = cachedTranslations.sort((a, b) => a.sequence - b.sequence)
        setTranslations(sortedCached)
        setChangingLanguage(false)

        // Générer les traductions manquantes en arrière-plan avec retry (non bloquant)
        if (uncachedTranslations.length > 0) {
          console.log(`🔄 Génération de ${uncachedTranslations.length} traduction(s) manquante(s) en arrière-plan...`)
          
          // Lancer le retry en arrière-plan sans bloquer
          ;(async () => {
            let retryCount = 0
            const maxRetries = 5 // Réduit à 5 tentatives pour être plus rapide
            let remaining = [...uncachedTranslations]
            
            while (retryCount < maxRetries && remaining.length > 0) {
              const results = await Promise.all(
                remaining.map(async (trans) => {
                  try {
                    const translationResponse = await translationAPI.get(session.code, trans.id, newLanguage)
                    const translatedText = translationResponse.data?.translated_text
                    const isTranslated = translatedText && translatedText !== trans.original_text
                    
                    if (isTranslated) {
                      return {
                        success: true,
                        translation: {
                          id: trans.id,
                          original_text: trans.original_text,
                          translated_text: translatedText,
                          source_language: trans.source_language,
                          target_language: newLanguage,
                          sequence: trans.sequence,
                          created_at: trans.created_at,
                        }
                      }
                    } else {
                      return { success: false, translation: trans }
                    }
                  } catch (error) {
                    console.error(`Erreur lors de la récupération de la traduction ${trans.id}:`, error)
                    return { success: false, translation: trans }
                  }
                })
              )
              
              // Séparer les succès des échecs
              const successful = results.filter(r => r.success).map(r => r.translation)
              const failed = results.filter(r => !r.success).map(r => r.translation)
              
              // Ajouter les traductions réussies à la liste
              if (successful.length > 0) {
                setTranslations(prev => {
                  const combined = [...prev, ...successful]
                  return combined.sort((a, b) => a.sequence - b.sequence)
                })
              }
              
              remaining = failed
              
              // Si toutes sont traduites, sortir de la boucle
              if (failed.length === 0) {
                break
              }
              
              retryCount++
              // Attendre avant de réessayer (500ms entre chaque tentative pour être plus rapide)
              if (retryCount < maxRetries) {
                await new Promise(resolve => setTimeout(resolve, 500))
              }
            }
          })()
        }

        // Charger le reste en arrière-plan
        const total = recentTranslationsResponse.total || 0
        if (total > 10) {
          loadingAllTranslationsRef.current = false // Réinitialiser pour permettre le rechargement
          loadAllTranslationsInBackground(session.code, newLanguage, sortedCached)
        }
      } else {
        setTranslations([])
        setChangingLanguage(false)
      }
    } catch (err) {
      console.error('Error changing language:', err)
      setError(getErrorMessage(err))
      setChangingLanguage(false)
    }
  }

  const checkControls = async () => {
    if (!session) return

    try {
      const response = await presentationAPI.getControls(session.code)
      if (response.success) {
        const controls = response.data
        setIsPaused(controls.paused)
        
        // Utiliser fontSize depuis localStorage si disponible, sinon depuis les contrôles
        const savedFontSize = localStorage.getItem('presentation_fontSize')
        if (savedFontSize) {
          const sizeMap = { 'small': 30, 'medium': 36, 'large': 48, 'xlarge': 60 }
          if (sizeMap[savedFontSize]) {
            setFontSize(sizeMap[savedFontSize])
          } else {
            const parsed = parseInt(savedFontSize, 10)
            if (!isNaN(parsed)) {
              setFontSize(parsed)
            }
          }
        } else if (controls.font_size) {
          // Le backend retourne maintenant un nombre
          const fontSizeValue = typeof controls.font_size === 'number' 
            ? controls.font_size 
            : parseInt(controls.font_size, 10)
          if (!isNaN(fontSizeValue)) {
            setFontSize(fontSizeValue)
            localStorage.setItem('presentation_fontSize', fontSizeValue.toString())
          }
        }
        
        // Restaurer currentSequence depuis les contrôles
        if (controls.current_sequence !== null && controls.current_sequence !== currentSequence) {
          setCurrentSequence(controls.current_sequence)
          // Filter translations to show up to this sequence
          setTranslations(prev => prev.filter(t => t.sequence <= controls.current_sequence))
        } else if (controls.current_sequence === null && currentSequence === null) {
          // Si pas de séquence définie, afficher toutes les traductions
          // (ne rien faire, les traductions sont déjà chargées)
        }
      }
    } catch (err) {
      console.error('Error checking controls:', err)
    }
  }

  const getFontSizeStyle = () => {
    return { fontSize: `${fontSize}px`, color: textColor }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-16 w-16 border-b-2 border-gray-900 mx-auto mb-4"></div>
          <p className="text-2xl text-gray-900">Chargement...</p>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center p-8">
        <div className="text-center max-w-md">
          <p className="text-3xl text-gray-900 mb-4">{error}</p>
          <p className="text-xl text-gray-600">Veuillez vérifier que la session est active</p>
        </div>
      </div>
    )
  }

  // Filter translations based on current sequence if set
  const displayedTranslations = currentSequence !== null
    ? translations.filter(t => t.sequence <= currentSequence)
    : translations

  // Keep only last 3 translations (comme dans ListenerPage)
  const recentTranslations = displayedTranslations.slice(-3)

  // Fonction pour formater le texte complet avec ponctuation (identique à ListenerPage)
  const formatTextWithPunctuation = (translationsList) => {
    if (translationsList.length === 0) return { text: '', untranslatedIndices: [] }

    let result = ''
    const untranslatedIndices = []
    
    translationsList.forEach((trans, index) => {
      const phraseText = trans.translated_text || trans.original_text || ''
      const isTranslated = trans.isTranslated !== undefined ? trans.isTranslated : (phraseText !== trans.original_text)
      
      // Marquer si non traduite
      if (!isTranslated) {
        untranslatedIndices.push(index)
      }
      
      let formatted = phraseText.trim()
      
      if (index === 0) {
        // Première phrase : mettre la première lettre en majuscule
        formatted = formatted.charAt(0).toUpperCase() + formatted.slice(1)
        result = formatted
      } else {
        // Phrases suivantes
        const prevTrans = translationsList[index - 1]
        
        // Déterminer la ponctuation basée sur la pause entre les traductions
        // On utilise la différence de temps entre les créations
        let punctuation = ''
        if (prevTrans.created_at && trans.created_at) {
          const prevTime = new Date(prevTrans.created_at).getTime()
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
        
        // Si la phrase précédente se termine par un point
        if (result.match(/\.\s*$/)) {
          // Nouvelle phrase après un point : commencer par une majuscule et ajouter un espace
          formatted = ' ' + formatted.charAt(0).toUpperCase() + formatted.slice(1)
        } else {
          // Pas de point précédent : pas de majuscule, juste ajouter un espace
          formatted = ' ' + formatted.toLowerCase()
        }
        
        result += formatted
        
        // Ajouter la ponctuation de cette phrase
        if (punctuation) {
          result += punctuation
        }
      }
    })
    
    return { text: result, untranslatedIndices }
  }

  return (
    <div className="min-h-screen bg-white text-gray-900 overflow-hidden">
      {/* Header - Minimal avec sélecteur de langue */}
      {session && (
        <div className="absolute top-4 left-4 right-4 flex justify-between items-center z-10">
          <div className="text-sm text-gray-600">
            <span className="font-semibold">{session.title}</span>
            {isPaused && (
              <span className="ml-4 px-3 py-1 bg-yellow-100 text-yellow-800 rounded-full text-xs font-semibold">
                EN PAUSE
              </span>
            )}
          </div>
          <div className="flex items-center space-x-4">
            <div className="text-sm text-gray-600">
              {getLanguageName(session.source_language)} → {getLanguageName(targetLanguage)}
            </div>
            <div className="flex items-center space-x-2">
              <select
                value={targetLanguage}
                onChange={(e) => handleLanguageChange(e.target.value)}
                className="px-3 py-1.5 text-sm border border-gray-300 rounded-md bg-white text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                disabled={changingLanguage}
              >
                {Object.entries(SUPPORTED_LANGUAGES).map(([code, lang]) => (
                  <option key={code} value={code}>
                    {lang.flag} {lang.name}
                  </option>
                ))}
              </select>
              {changingLanguage && (
                <Loader className="w-4 h-4 text-gray-600 animate-spin" />
              )}
              <ColorPicker
                value={textColor}
                onChange={setTextColor}
                label="Couleur du texte"
              />
            </div>
          </div>
        </div>
      )}

      {/* Main Content - Aligné à gauche comme ListenerPage */}
      <div className="flex items-start min-h-screen p-8 pt-24">
        <div className="w-full max-w-6xl mx-auto px-8">
          {recentTranslations.length === 0 ? (
            <div className="text-left">
              <p style={{ ...getFontSizeStyle(), opacity: 0.5 }}>
                En attente de traductions...
              </p>
            </div>
          ) : (
            <div style={getFontSizeStyle()} className="whitespace-pre-wrap leading-relaxed text-left">
              {(() => {
                const { text } = formatTextWithPunctuation(recentTranslations)
                // Afficher le texte formaté (seules les traductions validées sont affichées)
                return <p>{text}</p>
              })()}
              <div ref={translationsEndRef} />
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default PresentationPage
