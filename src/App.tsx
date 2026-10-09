import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { NotificationsPage, ProtectedLayout } from './components/Layout'
import { Login, Register } from './pages/Auth'
import HomePage from './pages/Home'
import CommunityPage from './pages/Community'
import PlannerPage from './planner/pages/PlannerPage'
import { PassportPage, RouteDetail } from './pages/Explore'
import SettingsPage from './pages/Settings'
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

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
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
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/search" element={<SearchPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
