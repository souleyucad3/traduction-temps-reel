/**
 * Traduit les messages d'erreur du backend en français
 */
export const translateError = (errorMessage) => {
  if (!errorMessage) return 'Une erreur est survenue'

  const error = errorMessage.toLowerCase()

  // PRIORITÉ 1: Erreurs de validation spécifiques (vérifier en premier)
  // Erreurs de confirmation de mot de passe (priorité la plus haute)
  if (error.includes('password confirmation') || 
      error.includes('password_confirmation') ||
      error.includes('confirmation does not match') ||
      error.includes('does not match') ||
      error.includes('ne correspond pas') ||
      (error.includes('confirmation') && error.includes('password'))) {
    return 'Les mots de passe ne correspondent pas.'
  }
  
  // Erreurs de validation spécifiques
  if (error.includes('email already exists') || error.includes('email has already been taken')) {
    return 'Cette adresse email est déjà utilisée.'
  }
  if (error.includes('invalid credentials') || error.includes('credentials do not match')) {
    return 'Email ou mot de passe incorrect.'
  }
  if (error.includes('min:8') && error.includes('password')) {
    return 'Le mot de passe doit contenir au moins 8 caractères.'
  }
  if (error.includes('required')) {
    return 'Ce champ est obligatoire.'
  }
  if (error.includes('email') && (error.includes('invalid') || error.includes('format'))) {
    return 'L\'adresse email n\'est pas valide.'
  }
  if (error.includes('password') && !error.includes('confirmation')) {
    return 'Le mot de passe ne respecte pas les critères requis.'
  }
  
  // Erreurs de validation génériques
  if (error.includes('validation') || error.includes('validation failed')) {
    return 'Les données saisies ne sont pas valides. Veuillez vérifier vos informations.'
  }

  // PRIORITÉ 2: Erreurs d'authentification
  if (error.includes('unauthorized') || error.includes('non autorisé')) {
    return 'Vous devez être connecté pour effectuer cette action.'
  }
  if (error.includes('unauthenticated')) {
    return 'Session expirée. Veuillez vous reconnecter.'
  }
  if (error.includes('forbidden') || error.includes('interdit')) {
    return 'Vous n\'avez pas la permission d\'effectuer cette action.'
  }

  // Erreurs de session
  if (error.includes('session not found')) {
    return 'Session introuvable. Vérifiez le code de session.'
  }
  if (error.includes('session has ended') || error.includes('session is ended')) {
    return 'Cette session est terminée.'
  }
  if (error.includes('session is not active')) {
    return 'Cette session n\'est pas active.'
  }

  // Erreurs de connexion
  if (error.includes('already connected')) {
    return 'Vous êtes déjà connecté à cette session.'
  }
  if (error.includes('listener not found')) {
    return 'Auditeur introuvable.'
  }
  if (error.includes('translation not found')) {
    return 'Traduction introuvable.'
  }

  // Erreurs d'inscription/connexion
  if (error.includes('email already exists') || error.includes('email has already been taken')) {
    return 'Cette adresse email est déjà utilisée.'
  }
  if (error.includes('invalid credentials') || error.includes('credentials do not match')) {
    return 'Email ou mot de passe incorrect.'
  }
  if (error.includes('too many attempts')) {
    return 'Trop de tentatives. Veuillez réessayer plus tard.'
  }

  // Erreurs réseau
  if (error.includes('network') || error.includes('network error')) {
    return 'Erreur de connexion. Vérifiez votre connexion internet.'
  }
  if (error.includes('timeout')) {
    return 'La requête a expiré. Veuillez réessayer.'
  }
  if (error.includes('connection refused')) {
    return 'Impossible de se connecter au serveur.'
  }

  // Erreurs génériques
  if (error.includes('not found') || error.includes('introuvable')) {
    return 'Ressource introuvable.'
  }
  if (error.includes('server error') || error.includes('internal server error')) {
    return 'Erreur serveur. Veuillez réessayer plus tard.'
  }
  if (error.includes('bad request')) {
    return 'Requête invalide. Veuillez vérifier vos données.'
  }

  // Erreurs de callback OAuth
  if (error.includes('invalid_callback') || error.includes('invalid callback')) {
    return 'Erreur lors de la connexion avec Google. Veuillez réessayer.'
  }
  if (error.includes('missing_token') || error.includes('missing token')) {
    return 'Erreur d\'authentification. Veuillez réessayer.'
  }

  // PRIORITÉ DERNIÈRE: Erreurs CSRF (vérifier en dernier pour éviter les faux positifs)
  // Seulement si aucune autre erreur spécifique n'a été détectée
  if (error.includes('csrf') || error.includes('token mismatch')) {
    return 'Erreur de sécurité. Veuillez rafraîchir la page et réessayer.'
  }

  // Si aucune traduction trouvée, retourner le message original
  return errorMessage
}

/**
 * Extrait le message d'erreur depuis une réponse d'erreur axios
 */
export const getErrorMessage = (error) => {
  // Erreur de validation avec plusieurs champs
  if (error.response?.data?.errors) {
    const errors = error.response.data.errors
    
    // Prioriser les erreurs de confirmation de mot de passe
    if (errors.password_confirmation) {
      const passwordError = Array.isArray(errors.password_confirmation) 
        ? errors.password_confirmation[0] 
        : errors.password_confirmation
      if (passwordError) {
        return translateError(passwordError)
      }
    }
    
    // Vérifier les erreurs de mot de passe
    if (errors.password) {
      const passwordError = Array.isArray(errors.password) 
        ? errors.password[0] 
        : errors.password
      const errorLower = passwordError.toLowerCase()
      
      // Détecter spécifiquement l'erreur de confirmation
      if (errorLower.includes('confirmation') || 
          errorLower.includes('does not match') || 
          errorLower.includes('ne correspond pas')) {
        return 'Les mots de passe ne correspondent pas.'
      }
      
      return translateError(passwordError)
    }
    
    // Prendre la première erreur disponible
    const firstError = Object.values(errors)[0]
    const errorMessage = Array.isArray(firstError) ? firstError[0] : firstError
    return translateError(errorMessage)
  }

  // Message d'erreur simple
  if (error.response?.data?.message) {
    return translateError(error.response.data.message)
  }

  // Erreur réseau
  if (error.message) {
    return translateError(error.message)
  }

  // Erreur générique
  return 'Une erreur est survenue. Veuillez réessayer.'
}

