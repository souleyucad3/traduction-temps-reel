export const SUPPORTED_LANGUAGES = {
  apc: { name: 'العربية اللبنانية', flag: '🇱🇧' }, // Arabe libanais
  ar: { name: 'العربية', flag: '🇸🇦' }, // Arabe standard
  en: { name: 'English', flag: '🇬🇧' }, // Anglais
  fa: { name: 'فارسی', flag: '🇮🇷' }, // Iranais (Farsi)
  fr: { name: 'Français', flag: '🇫🇷' }, // Français
  ur: { name: 'اردو', flag: '🇵🇰' }, // Pakistanais (Urdu)
  zh: { name: '中文', flag: '🇨🇳' }, // Chinois
}

export const getLanguageName = (code) => {
  return SUPPORTED_LANGUAGES[code]?.name || code
}

export const getLanguageFlag = (code) => {
  return SUPPORTED_LANGUAGES[code]?.flag || '🌐'
}

export const formatTime = (date) => {
  if (!date) return ''
  const d = new Date(date)
  return d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
}

export const formatDate = (date) => {
  if (!date) return ''
  const d = new Date(date)
  return d.toLocaleDateString('fr-FR', { 
    day: '2-digit', 
    month: '2-digit', 
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })
}
