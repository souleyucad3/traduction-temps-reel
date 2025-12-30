import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { translateError } from '../utils/errorTranslations'

function AuthCallbackPage() {
  const navigate = useNavigate()
  const { login } = useAuth()
  const [searchParams] = useSearchParams()
  const [error, setError] = useState(null)

  useEffect(() => {
    const errorParam = searchParams.get('error')
    if (errorParam) {
      setError(translateError(errorParam))
      setTimeout(() => navigate('/login'), 3000)
      return
    }

    const token = searchParams.get('token')
    const userParam = searchParams.get('user')

    if (token && userParam) {
      try {
        // Decode the user parameter
        const decodedUser = decodeURIComponent(userParam)
        const user = JSON.parse(atob(decodedUser))
        
        // Use auth context to login
        login(user, token)
        
        // Redirect to home
        navigate('/')
      } catch (error) {
        console.error('Error parsing user data:', error)
        setError(translateError('invalid_callback'))
        setTimeout(() => navigate('/login'), 3000)
      }
    } else {
      console.error('Missing token or user param')
      setError(translateError('missing_token'))
      setTimeout(() => navigate('/login'), 3000)
    }
  }, [searchParams, navigate, login])

  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="text-center">
        {error ? (
          <>
            <div className="bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300 p-4 rounded-lg mb-4 max-w-md">
              {error}
            </div>
            <p className="text-sm text-gray-600 dark:text-gray-400">
              Redirection vers la page de connexion...
            </p>
          </>
        ) : (
          <>
            <div className="animate-spin rounded-full h-16 w-16 border-b-2 border-primary-600 mx-auto mb-4"></div>
            <p className="text-lg text-gray-600 dark:text-gray-300">
              Connexion en cours...
            </p>
          </>
        )}
      </div>
    </div>
  )
}

export default AuthCallbackPage

