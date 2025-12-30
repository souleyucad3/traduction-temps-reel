import { BrowserRouter as Router, Routes, Route } from 'react-router-dom'
import { AuthProvider } from './contexts/AuthContext'
import ProtectedRoute from './components/ProtectedRoute'
import HomePage from './pages/HomePage'
import PresenterPage from './pages/PresenterPage'
import ListenerPage from './pages/ListenerPage'
import PresentationPage from './pages/PresentationPage'
import HistoryPage from './pages/HistoryPage'
import LoginPage from './pages/LoginPage'
import RegisterPage from './pages/RegisterPage'
import AuthCallbackPage from './pages/AuthCallbackPage'

function App() {
  return (
    <AuthProvider>
      <Router>
        <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 dark:from-gray-900 dark:to-gray-800">
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/auth/callback" element={<AuthCallbackPage />} />
            <Route 
              path="/presenter" 
              element={
                <ProtectedRoute>
                  <PresenterPage />
                </ProtectedRoute>
              } 
            />
            <Route path="/listener" element={<ListenerPage />} />
            <Route path="/listener/:code" element={<ListenerPage />} />
            <Route path="/presentation" element={<PresentationPage />} />
            <Route path="/presentation/:code" element={<PresentationPage />} />
            <Route 
              path="/history" 
              element={
                <ProtectedRoute>
                  <HistoryPage />
                </ProtectedRoute>
              } 
            />
            <Route path="/history/:code" element={<HistoryPage />} />
          </Routes>
        </div>
      </Router>
    </AuthProvider>
  )
}

export default App
