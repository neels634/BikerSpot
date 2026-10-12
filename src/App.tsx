import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useAuth } from './backend/auth'
import { useApplyTheme } from './theme'
import { ProtectedLayout } from './components/Layout'
import NotificationsPage from './notifications/NotificationsPage'
import PostPage from './pages/Post'
import { ForgotPassword, Login, Register, ResetPassword } from './pages/Auth'
import HomePage from './pages/Home'
import CommunityPage from './pages/Community'
import PlannerPage from './planner/pages/PlannerPage'
import { PassportPage, RouteDetail } from './pages/Explore'
import SettingsPage from './pages/Settings'
import WelcomePage from './pages/Welcome'
import BikesPage, { BikeDetail, ComparePage } from './pages/Bikes'
import ProfilePage, { RiderProfile } from './pages/Profile'
import SearchPage from './pages/Search'
import DiscoverPage from './booking/pages/Discover'
import RideDetailPage from './booking/pages/RideDetail'
import BookFlowPage from './booking/pages/BookFlow'
import MyBookingsPage, { BookingDetailPage } from './booking/pages/MyBookings'
import OrganizerPage from './booking/pages/Organizer'
import RideFormPage from './booking/pages/RideForm'

const PosterPage = lazy(() => import('./pages/Poster'))
// Route library (1,000 routes) is lazy-loaded so its data stays out of the main bundle.
const RouteLibraryPage = lazy(() => import('./planner/pages/LibraryPages').then((m) => ({ default: m.RouteLibraryPage })))
const RouteOptionsPage = lazy(() => import('./planner/pages/LibraryPages').then((m) => ({ default: m.RouteOptionsPage })))
const LibraryRouteDetailPage = lazy(() => import('./planner/pages/LibraryPages').then((m) => ({ default: m.LibraryRouteDetailPage })))
const lazyPage = (el: React.ReactNode) => <Suspense fallback={<div className="skeleton h-96" />}>{el}</Suspense>

/** A password-reset link signs the rider in for one purpose: send them to choose a new password wherever they landed. */
function RecoveryRedirect() {
  const recovery = useAuth((a) => a.recovery)
  const { pathname } = useLocation()
  return recovery && pathname !== '/reset-password' ? <Navigate to="/reset-password" replace /> : null
}

export default function App() {
  useApplyTheme()
  return (
    <>
    <RecoveryRedirect />
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/welcome" element={<WelcomePage />} />
      <Route element={<ProtectedLayout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/community" element={<CommunityPage />} />
        <Route path="/community/:id" element={<CommunityPage />} />
        <Route path="/explore" element={<PlannerPage />} />
        <Route path="/explore/passport" element={<PassportPage />} />
        <Route path="/explore/routes" element={lazyPage(<RouteLibraryPage />)} />
        <Route path="/explore/routes/to/:destId" element={lazyPage(<RouteOptionsPage />)} />
        <Route path="/explore/routes/r/:routeId" element={lazyPage(<LibraryRouteDetailPage />)} />
        <Route path="/explore/:id" element={<RouteDetail />} />
        <Route path="/book-rides" element={<DiscoverPage />} />
        <Route path="/book-rides/bookings" element={<MyBookingsPage />} />
        <Route path="/book-rides/bookings/:ref" element={<BookingDetailPage />} />
        <Route path="/book-rides/organizer" element={<OrganizerPage />} />
        <Route path="/book-rides/organizer/new" element={<RideFormPage />} />
        <Route path="/book-rides/organizer/:id/edit" element={<RideFormPage />} />
        <Route path="/book-rides/:id" element={<RideDetailPage />} />
        <Route path="/book-rides/:id/book" element={<BookFlowPage />} />
        <Route path="/bikes" element={<BikesPage />} />
        <Route path="/bikes/compare" element={<ComparePage />} />
        <Route path="/bikes/:id" element={<BikeDetail />} />
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/u/:username" element={<RiderProfile />} />
        <Route path="/poster" element={<Suspense fallback={<div className="skeleton h-96" />}><PosterPage /></Suspense>} />
        <Route path="/notifications" element={<NotificationsPage />} />
        <Route path="/post/:id" element={<PostPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/search" element={<SearchPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </>
  )
}
