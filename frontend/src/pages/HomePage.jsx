import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { Presentation, Users, Globe, LogIn, LogOut } from 'lucide-react'

function HomePage() {
  const navigate = useNavigate()
  const { user, logout } = useAuth()
  const [sessionCode, setSessionCode] = useState('')

  const handleJoinSession = (e) => {
    e.preventDefault()
    if (sessionCode.trim()) {
      navigate(`/listener/${sessionCode.toUpperCase()}`)
    }
  }

  const handleLogout = () => {
    logout() // Ne plus attendre, la fonction logout est maintenant synchrone côté UI
    navigate('/')
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="max-w-4xl w-full">
        {/* Auth Header */}
        {user && (
          <div className="card mb-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 rounded-full bg-primary-100 dark:bg-primary-900/30 flex items-center justify-center text-2xl">
                  👤
                </div>
                <div>
                  <p className="font-semibold text-gray-900 dark:text-white">{user.name}</p>
                  <p className="text-sm text-gray-600 dark:text-gray-400">{user.email}</p>
                </div>
              </div>
              <button
                onClick={handleLogout}
                className="btn btn-secondary flex items-center space-x-2"
              >
                <LogOut className="w-4 h-4" />
                <span>Déconnexion</span>
              </button>
            </div>
          </div>
        )}

        {/* Header */}
        <div className="text-center mb-12">
          <div className="flex items-center justify-center mb-4">
            <Globe className="w-16 h-16 text-primary-600" />
          </div>
          <h1 className="text-5xl font-bold text-gray-900 dark:text-white mb-4">
            Translation App
          </h1>
          <p className="text-xl text-gray-600 dark:text-gray-300">
            Traduction en temps réel pour vos présentations
          </p>
        </div>

        {/* Main Options */}
        <div className="grid md:grid-cols-2 gap-6 mb-8">
          {/* Presenter Card */}
          <button
            onClick={() => navigate('/presenter')}
            className="card hover:shadow-xl transition-all duration-300 hover:scale-105 cursor-pointer text-left group"
          >
            <div className="flex items-start space-x-4">
              <div className="p-3 bg-primary-100 dark:bg-primary-900/30 rounded-lg group-hover:bg-primary-200 dark:group-hover:bg-primary-800/40 transition-colors">
                <Presentation className="w-8 h-8 text-primary-600" />
              </div>
              <div className="flex-1">
                <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">
                  Je suis présentateur
                </h2>
                <p className="text-gray-600 dark:text-gray-300">
                  Créez une session de présentation et diffusez vos paroles traduites en temps réel
                </p>
              </div>
            </div>
          </button>

          {/* Listener Card */}
          <div className="card">
            <div className="flex items-start space-x-4">
              <div className="p-3 bg-green-100 dark:bg-green-900/30 rounded-lg">
                <Users className="w-8 h-8 text-green-600" />
              </div>
              <div className="flex-1">
                <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">
                  Je suis auditeur
                </h2>
                <p className="text-gray-600 dark:text-gray-300 mb-4">
                  Rejoignez une session avec le code de présentation
                </p>
                <form onSubmit={handleJoinSession} className="space-y-3">
                  <input
                    type="text"
                    value={sessionCode}
                    onChange={(e) => setSessionCode(e.target.value.toUpperCase())}
                    placeholder="CODE SESSION"
                    maxLength={6}
                    className="input w-full text-center text-2xl font-mono tracking-widest"
                  />
                  <button
                    type="submit"
                    disabled={sessionCode.length < 4}
                    className="btn btn-primary w-full"
                  >
                    Rejoindre la session
                  </button>
                </form>
              </div>
            </div>
          </div>
        </div>

        {/* Features */}
        <div className="card bg-gray-50 dark:bg-gray-900/50">
          <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
            Fonctionnalités
          </h3>
          <ul className="grid md:grid-cols-3 gap-4 text-gray-600 dark:text-gray-300">
            <li className="flex items-start">
              <span className="text-green-500 mr-2">✓</span>
              <span>Traduction en temps réel</span>
            </li>
            <li className="flex items-start">
              <span className="text-green-500 mr-2">✓</span>
              <span>16+ langues supportées</span>
            </li>
            <li className="flex items-start">
              <span className="text-green-500 mr-2">✓</span>
              <span>Connexion instantanée</span>
            </li>
            <li className="flex items-start">
              <span className="text-green-500 mr-2">✓</span>
              <span>Historique des traductions</span>
            </li>
            <li className="flex items-start">
              <span className="text-green-500 mr-2">✓</span>
              <span>Auditeurs illimités</span>
            </li>
            <li className="flex items-start">
              <span className="text-green-500 mr-2">✓</span>
              <span>Historique des connexions</span>
            </li>
          </ul>
        </div>

        {/* Auth Section */}
        {!user && (
          <div className="mt-8 text-center">
            <p className="text-gray-600 dark:text-gray-400 mb-4">
              Connectez-vous pour accéder à vos sessions et voir vos logs
            </p>
            <div className="flex justify-center space-x-4">
              <button
                onClick={() => navigate('/login')}
                className="btn btn-primary flex items-center space-x-2"
              >
                <LogIn className="w-5 h-5" />
                <span>Se connecter</span>
              </button>
              <button
                onClick={() => navigate('/register')}
                className="btn btn-secondary"
              >
                S'inscrire
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export default HomePage
