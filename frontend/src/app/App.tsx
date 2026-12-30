// Routes. Every screen renders inside AppLayout (navigation, search, loading and offline states).
import { lazy, Suspense, useEffect } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import Splash from '../features/auth/Splash'
import WelcomePage from '../features/auth/WelcomePage'
import ForgotPasswordPage from '../features/auth/ForgotPasswordPage'
import EmailVerificationPage from '../features/auth/EmailVerificationPage'
import CreatePage from '../features/create/CreatePage'
import EditorPage from '../features/editor/EditorPage'
import SearchPage from '../features/search/SearchPage'
import LegalPage from '../features/legal/LegalPage'
import SettingsPage from '../features/settings/SettingsPage'
import HomePage from '../features/home/HomePage'
import PostPage from '../features/posts/PostPage'
import RelayPage from '../features/relay/RelayPage'
import JoinPage from '../features/relay/JoinPage'
import ActivityPage from '../features/profile/ActivityPage'
import EditProfilePage from '../features/profile/EditProfilePage'
import ProfilePage from '../features/profile/ProfilePage'
import SnipsPage from '../features/snips/SnipsPage'
import { EmptyState, Skeleton } from '../shared/components/States'
import { useAuthBoot } from '../shared/hooks/useAuthBoot'
import { useTheme } from '../shared/hooks/useTheme'
import { useAuth } from '../shared/store/authStore'
import AppLayout from './layouts/AppLayout'
import './app.css'
import { refreshPush } from '../shared/services/push'

// Loaded only by admins, when they open it.
const AdminPage = lazy(() => import('../features/admin/AdminPage'))

export default function App() {
  useTheme()
  useAuthBoot()
  const { status, guest, user } = useAuth()
  const { pathname } = useLocation()
  const signedInId = status === 'signedIn' ? user?.id : undefined
  useEffect(() => { if (signedInId) refreshPush(signedInId) }, [signedInId])

  // Anyone may read these, before signing in too.
  if (['/privacy', '/terms', '/rules'].includes(pathname)) return <LegalPage />

  // A guest does not wait for the server check. Everyone else sees the Welcome screen unless signed in.
  if (status === 'checking' && !guest) return <Splash />
  const allowed = status === 'signedIn' || guest
  if (!allowed && pathname !== '/welcome' && pathname !== '/forgot-password') return <Navigate to="/welcome" replace />
  if (status === 'signedIn' && pathname === '/welcome') return <Navigate to="/" replace />
  // Signed-in users with unverified email must complete verification before accessing the app.
  if (status === 'signedIn' && user?.email && !user.emailVerifiedAt && pathname !== '/verify-email') {
    return <Navigate to="/verify-email" replace />
  }

  return (
    <Routes>
      <Route path="/welcome" element={<WelcomePage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/verify-email" element={<EmailVerificationPage />} />
      <Route element={<AppLayout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/search" element={<SearchPage />} />
        <Route path="/explore" element={<Navigate to="/search" replace />} />
        <Route path="/signature/settings" element={<SettingsPage />} />
        <Route path="/post/:postId" element={<PostPage />} />
        <Route path="/snips" element={<SnipsPage />} />
        <Route path="/create/:kind" element={<CreatePage />} />
        <Route path="/relay/join/:code" element={<JoinPage />} />
        <Route path="/relay/:chatId?" element={<RelayPage />} />
        <Route path="/signature" element={<ProfilePage />} />
        <Route path="/signature/edit" element={<EditProfilePage />} />
        <Route path="/signature/activity" element={<ActivityPage />} />
        <Route path="/signature/:userId" element={<ProfilePage />} />
        {/* Legacy /profile links redirect to the matching /signature page. */}
        <Route path="/profile/edit" element={<Navigate to="/signature/edit" replace />} />
        <Route path="/profile/activity" element={<Navigate to="/signature/activity" replace />} />
        <Route path="/profile/settings" element={<Navigate to="/signature/settings" replace />} />
        <Route path="/profile/:userId" element={<Navigate to="/signature" replace />} />
        <Route path="/profile" element={<Navigate to="/signature" replace />} />
        {/* Video editor (linked from the Quick Create menu). */}
        <Route path="/editor" element={<EditorPage />} />
        {/* The server refuses anyone who is not an admin. */}
        <Route path="/admin" element={<Suspense fallback={<Skeleton />}><AdminPage /></Suspense>} />
        <Route path="*" element={<EmptyState title="Page not found" />} />
      </Route>
    </Routes>
  )
}