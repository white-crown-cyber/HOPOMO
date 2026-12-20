// Routes. Every screen renders inside AppLayout (navigation, search, loading and offline states).
import { Navigate, Route, Routes } from 'react-router-dom'
import CreatePage from '../features/create/CreatePage'
import EditorPage from '../features/editor/EditorPage'
import SearchPage from '../features/search/SearchPage'
import SettingsPage from '../features/settings/SettingsPage'
import HomePage from '../features/home/HomePage'
import PostPage from '../features/posts/PostPage'
import RelayPage from '../features/relay/RelayPage'
import ActivityPage from '../features/profile/ActivityPage'
import EditProfilePage from '../features/profile/EditProfilePage'
import ProfilePage from '../features/profile/ProfilePage'
import SnipsPage from '../features/snips/SnipsPage'
import { EmptyState } from '../shared/components/States'
import { useTheme } from '../shared/hooks/useTheme'
import AppLayout from './layouts/AppLayout'
import './app.css'

export default function App() {
  useTheme()
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/search" element={<SearchPage />} />
        <Route path="/explore" element={<Navigate to="/search" replace />} />
        <Route path="/profile/settings" element={<SettingsPage />} />
        <Route path="/post/:postId" element={<PostPage />} />
        <Route path="/snips" element={<SnipsPage />} />
        <Route path="/create/:kind" element={<CreatePage />} />
        <Route path="/relay/:chatId?" element={<RelayPage />} />
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/profile/edit" element={<EditProfilePage />} />
        <Route path="/profile/activity" element={<ActivityPage />} />
        <Route path="/profile/:userId" element={<ProfilePage />} />
        <Route path="/signature/*" element={<Navigate to="/profile" replace />} />
        {/* Kept from the starter. Not linked in the menus until editing works. */}
        <Route path="/editor" element={<EditorPage />} />
        <Route path="*" element={<EmptyState title="Page not found" />} />
      </Route>
    </Routes>
  )
}
