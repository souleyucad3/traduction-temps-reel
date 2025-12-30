import { useState, useEffect, useMemo } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { sessionAPI, translationAPI } from '../services/api'
import { getErrorMessage } from '../utils/errorTranslations'
import { ArrowLeft, Loader, Calendar, Clock, Globe } from 'lucide-react'
import { SUPPORTED_LANGUAGES, getLanguageName } from '../utils/helpers'

function HistoryPage() {
  const { code } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const [loading, setLoading] = useState(true)
  const [changingLanguage, setChangingLanguage] = useState(false)
  const [error, setError] = useState(null)
  const [session, setSession] = useState(null)
  const [translations, setTranslations] = useState([])
  // Récupérer la langue sauvegardée ou utiliser 'en' par défaut
  const [selectedLanguage, setSelectedLanguage] = useState(() => {
    return localStorage.getItem('history_default_language') || 'en'
  })
  
  const [allSessions, setAllSessions] = useState([])
  const [showAllSessions, setShowAllSessions] = useState(false)

  useEffect(() => {
    if (code) {
      // Charger la langue sauvegardée pour cette session avant de charger l'historique
      const saved = localStorage.getItem(`history_language_${code}`)
      const languageToUse = saved || selectedLanguage
      if (saved && saved !== selectedLanguage) {
        setSelectedLanguage(saved)
      }
      loadSessionHistory(code, languageToUse)
    } else if (user) {
      loadAllSessions()
    }
  }, [code, user])

  const loadSessionHistory = async (sessionCode, language = selectedLanguage) => {
    setLoading(true)
    setError(null)
    try {
      // Charger la session et les traductions avec cache en parallèle
      const [sessionResponse, transResponse] = await Promise.all([
        sessionAPI.get(sessionCode),
        sessionAPI.getTranslations(sessionCode, language)
      ])
      
      if (!sessionResponse.success) {
        throw new Error('Session non trouvée')
      }
      setSession(sessionResponse.data)

      const allTranslations = transResponse.data || []
      
      // Séparer les traductions en cache de celles qui ne le sont pas
      const cachedTranslations = []
      const uncachedTranslations = []
      
      allTranslations.forEach(trans => {
        const formatted = {
          id: trans.id,
          original_text: trans.original_text,
          translated_text: trans.translated_text !== null && trans.translated_text !== undefined && trans.translated_text !== trans.original_text 
            ? trans.translated_text 
            : trans.original_text,
          source_language: trans.source_language,
          target_language: language,
          sequence: trans.sequence,
          created_at: trans.created_at,
        }
        
        if (trans.translated_text !== null && trans.translated_text !== undefined && trans.translated_text !== trans.original_text) {
          cachedTranslations.push(formatted)
        } else {
          uncachedTranslations.push(trans)
        }
      })
      
      // Afficher immédiatement les traductions en cache
      const sortedCached = cachedTranslations.sort((a, b) => a.sequence - b.sequence)
      setTranslations(sortedCached)
      setLoading(false) // Afficher l'interface immédiatement
      
      // Générer les traductions manquantes en parallèle par petits groupes pour éviter la surcharge
      if (uncachedTranslations.length > 0) {
        console.log(`🔄 Génération de ${uncachedTranslations.length} traduction(s) manquante(s)...`)
        
        // Traiter par groupes de 25 traductions pour équilibrer performance et charge serveur
        const BATCH_SIZE = 25
        const allUncachedResults = []
        
        for (let i = 0; i < uncachedTranslations.length; i += BATCH_SIZE) {
          const batch = uncachedTranslations.slice(i, i + BATCH_SIZE)
          
          // Générer le batch en parallèle
          const batchResults = await Promise.all(
            batch.map(async (trans) => {
              try {
                const translationResponse = await translationAPI.get(sessionCode, trans.id, language)
                const translatedText = translationResponse.data?.translated_text
                return {
                  id: trans.id,
                  original_text: trans.original_text,
                  translated_text: translatedText && translatedText !== trans.original_text ? translatedText : trans.original_text,
                  source_language: trans.source_language,
                  target_language: language,
                  sequence: trans.sequence,
                  created_at: trans.created_at,
                }
              } catch (error) {
                console.error(`Erreur lors de la récupération de la traduction ${trans.id}:`, error)
                return {
                  id: trans.id,
                  original_text: trans.original_text,
                  translated_text: trans.original_text,
                  source_language: trans.source_language,
                  target_language: language,
                  sequence: trans.sequence,
                  created_at: trans.created_at,
                }
              }
            })
          )
          
          allUncachedResults.push(...batchResults)
          
          // Mettre à jour progressivement l'affichage après chaque batch
          const currentAll = [...sortedCached, ...allUncachedResults]
          const currentSorted = currentAll.sort((a, b) => a.sequence - b.sequence)
          setTranslations(currentSorted)
        }
        
        console.log(`✅ ${allUncachedResults.length} traduction(s) générée(s) et affichée(s)`)
      }
      
      // Sauvegarder la langue sélectionnée
      if (sessionCode) {
        localStorage.setItem(`history_language_${sessionCode}`, language)
      }
    } catch (err) {
      console.error('Error loading session history:', err)
      setError(getErrorMessage(err))
      setLoading(false)
    }
  }

  const loadAllSessions = async () => {
    setLoading(true)
    setError(null)
    try {
      // Récupérer toutes les sessions de l'utilisateur
      const response = await sessionAPI.getMySessions()
      if (response.success) {
        setAllSessions(response.data || [])
        setShowAllSessions(true)
      }
    } catch (err) {
      console.error('Error loading all sessions:', err)
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  const handleLanguageChange = async (newLanguage) => {
    setSelectedLanguage(newLanguage)
    // Sauvegarder la langue immédiatement
    if (code) {
      localStorage.setItem(`history_language_${code}`, newLanguage)
    } else {
      localStorage.setItem('history_default_language', newLanguage)
    }
    
    if (code) {
      // Recharger les traductions dans la nouvelle langue sans recharger toute la page
      setChangingLanguage(true)
      try {
        // Charger les traductions avec la nouvelle langue
        const transResponse = await sessionAPI.getTranslations(code, newLanguage)
        const allTranslations = transResponse.data || []
        
        // Séparer les traductions en cache de celles qui ne le sont pas
        const cachedTranslations = []
        const uncachedTranslations = []
        
        allTranslations.forEach(trans => {
          const formatted = {
            id: trans.id,
            original_text: trans.original_text,
            translated_text: trans.translated_text !== null && trans.translated_text !== undefined && trans.translated_text !== trans.original_text 
              ? trans.translated_text 
              : trans.original_text,
            source_language: trans.source_language,
            target_language: newLanguage,
            sequence: trans.sequence,
            created_at: trans.created_at,
          }
          
          if (trans.translated_text !== null && trans.translated_text !== undefined && trans.translated_text !== trans.original_text) {
            cachedTranslations.push(formatted)
          } else {
            uncachedTranslations.push(trans)
          }
        })
        
        // Afficher immédiatement les traductions en cache
        const sortedCached = cachedTranslations.sort((a, b) => a.sequence - b.sequence)
        setTranslations(sortedCached)
        setChangingLanguage(false) // Permettre de changer à nouveau la langue
        
        // Générer les traductions manquantes en parallèle par petits groupes (non bloquant)
        if (uncachedTranslations.length > 0) {
          console.log(`🔄 Génération de ${uncachedTranslations.length} traduction(s) manquante(s) en arrière-plan...`)
          
          // Lancer en arrière-plan sans bloquer
          ;(async () => {
            const BATCH_SIZE = 25
            const allUncachedResults = []
            
            for (let i = 0; i < uncachedTranslations.length; i += BATCH_SIZE) {
              const batch = uncachedTranslations.slice(i, i + BATCH_SIZE)
              
              const batchResults = await Promise.all(
                batch.map(async (trans) => {
                  try {
                    const translationResponse = await translationAPI.get(code, trans.id, newLanguage)
                    const translatedText = translationResponse.data?.translated_text
                    return {
                      id: trans.id,
                      original_text: trans.original_text,
                      translated_text: translatedText && translatedText !== trans.original_text ? translatedText : trans.original_text,
                      source_language: trans.source_language,
                      target_language: newLanguage,
                      sequence: trans.sequence,
                      created_at: trans.created_at,
                    }
                  } catch (error) {
                    console.error(`Erreur lors de la récupération de la traduction ${trans.id}:`, error)
                    return {
                      id: trans.id,
                      original_text: trans.original_text,
                      translated_text: trans.original_text,
                      source_language: trans.source_language,
                      target_language: newLanguage,
                      sequence: trans.sequence,
                      created_at: trans.created_at,
                    }
                  }
                })
              )
              
              allUncachedResults.push(...batchResults)
              
              // Mettre à jour progressivement l'affichage
              setTranslations(prev => {
                const existingIds = prev.map(t => t.id)
                const newTranslations = batchResults.filter(t => !existingIds.includes(t.id))
                const currentAll = [...prev, ...newTranslations]
                const currentSorted = currentAll.sort((a, b) => a.sequence - b.sequence)
                return currentSorted
              })
            }
            
            console.log(`✅ ${allUncachedResults.length} traduction(s) générée(s) et affichée(s)`)
          })()
        }
      } catch (err) {
        console.error('Error changing language:', err)
        setError(getErrorMessage(err))
        setChangingLanguage(false)
      }
    }
  }

  const formatDate = (dateString) => {
    const date = new Date(dateString)
    return date.toLocaleDateString('fr-FR', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  }

  // Fonction pour formater le texte complet avec ponctuation (identique au texte en direct)
  // Utilisation de useMemo pour éviter les recalculs inutiles
  const formattedText = useMemo(() => {
    if (translations.length === 0) return ''

    let result = ''
    
    translations.forEach((trans, index) => {
      const phraseText = trans.translated_text || trans.original_text || ''
      let formatted = phraseText.trim()
      
      if (index === 0) {
        // Première phrase : mettre la première lettre en majuscule
        formatted = formatted.charAt(0).toUpperCase() + formatted.slice(1)
        result = formatted
      } else {
        // Phrases suivantes
        const prevTrans = translations[index - 1]
        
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
    
    return result
  }, [translations])

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="text-center">
          <Loader className="w-12 h-12 text-primary-600 animate-spin mx-auto mb-4" />
          <p className="text-lg text-gray-600 dark:text-gray-300">
            Chargement de l'historique...
          </p>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="text-center max-w-md">
          <p className="text-3xl text-gray-900 dark:text-white mb-4">{error}</p>
          <button
            onClick={() => navigate(-1)}
            className="btn btn-primary"
          >
            Retour
          </button>
        </div>
      </div>
    )
  }

  if (showAllSessions && !code) {
    return (
      <div className="min-h-screen p-4">
        <div className="max-w-6xl mx-auto">
          <div className="mb-6">
            <button
              onClick={() => navigate('/')}
              className="btn btn-secondary mb-4 flex items-center space-x-2"
            >
              <ArrowLeft className="w-5 h-5" />
              <span>Retour à l'accueil</span>
            </button>
            <h1 className="text-3xl font-bold text-gray-900 dark:text-white mb-2">
              Historique complet de toutes les sessions
            </h1>
            <p className="text-gray-600 dark:text-gray-400">
              Toutes vos sessions de présentation organisées par date
            </p>
          </div>

          {allSessions.length === 0 ? (
            <div className="card text-center py-12">
              <p className="text-lg text-gray-500 dark:text-gray-400">
                Aucune session trouvée
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {allSessions.map((sessionItem) => (
                <div
                  key={sessionItem.code}
                  className="card cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
                  onClick={() => navigate(`/history/${sessionItem.code}`)}
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <h3 className="text-xl font-semibold text-gray-900 dark:text-white mb-2">
                        {sessionItem.title}
                      </h3>
                      <p className="text-sm text-gray-600 dark:text-gray-400 mb-1">
                        Présentateur: {sessionItem.presenter_name}
                      </p>
                      <p className="text-sm text-gray-600 dark:text-gray-400 mb-1">
                        Code: <span className="font-mono font-bold">{sessionItem.code}</span>
                      </p>
                      <div className="flex items-center space-x-4 mt-2 text-sm text-gray-500 dark:text-gray-400">
                        <span className="flex items-center space-x-1">
                          <Calendar className="w-4 h-4" />
                          <span>{formatDate(sessionItem.created_at)}</span>
                        </span>
                        <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                          sessionItem.status === 'active' ? 'bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-300' :
                          sessionItem.status === 'ended' ? 'bg-gray-100 dark:bg-gray-800 text-gray-800 dark:text-gray-300' :
                          'bg-yellow-100 dark:bg-yellow-900/30 text-yellow-800 dark:text-yellow-300'
                        }`}>
                          {sessionItem.status === 'active' ? 'Active' :
                           sessionItem.status === 'ended' ? 'Terminée' : 'En pause'}
                        </span>
                      </div>
                    </div>
                    <ArrowLeft className="w-5 h-5 text-gray-400 transform rotate-180" />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen p-4">
      <div className="max-w-6xl mx-auto">
        <div className="mb-6">
          <button
            onClick={() => navigate(-1)}
            className="btn btn-secondary mb-4 flex items-center space-x-2"
          >
            <ArrowLeft className="w-5 h-5" />
            <span>Retour</span>
          </button>
          <h1 className="text-3xl font-bold text-gray-900 dark:text-white mb-2">
            Historique complet
          </h1>
          {session && (
            <div className="text-gray-600 dark:text-gray-400">
              <p className="font-semibold text-lg">{session.title}</p>
              <p className="text-sm">Présentateur: {session.presenter_name}</p>
              <p className="text-sm">Code: <span className="font-mono font-bold">{session.code}</span></p>
            </div>
          )}
        </div>

        <div className="card mb-4">
          <div className="flex items-center justify-between flex-wrap gap-4">
            <div className="flex items-center space-x-4">
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                Langue de traduction
              </label>
              {session && (
                <span className="text-sm text-gray-600 dark:text-gray-400">
                  {getLanguageName(session.source_language)} → {getLanguageName(selectedLanguage)}
                </span>
              )}
            </div>
            <div className="flex items-center space-x-2">
              <select
                value={selectedLanguage}
                onChange={(e) => handleLanguageChange(e.target.value)}
                className="input"
                disabled={changingLanguage}
              >
                {Object.entries(SUPPORTED_LANGUAGES).map(([code, lang]) => (
                  <option key={code} value={code}>
                    {lang.flag} {lang.name}
                  </option>
                ))}
              </select>
              {changingLanguage && (
                <Loader className="w-4 h-4 text-primary-600 animate-spin" />
              )}
            </div>
          </div>
        </div>

        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-semibold text-gray-900 dark:text-white">
              Toutes les traductions
            </h2>
            <span className="text-sm text-gray-600 dark:text-gray-300">
              {translations.length} message{translations.length > 1 ? 's' : ''}
            </span>
          </div>

          <div className="bg-gray-50 dark:bg-gray-900 rounded-lg p-6 min-h-[500px]">
            {translations.length === 0 ? (
              <div className="text-center text-gray-500 dark:text-gray-400 py-12">
                <p className="text-lg">Aucune traduction disponible</p>
              </div>
            ) : (
              <p className="text-gray-900 dark:text-white text-lg leading-relaxed whitespace-pre-wrap">
                {formattedText}
              </p>
            )}
          </div>
        </div>

        {user && (
          <div className="mt-4 text-center">
            <button
              onClick={() => navigate('/history')}
              className="btn btn-secondary"
            >
              Voir toutes mes sessions
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

export default HistoryPage

