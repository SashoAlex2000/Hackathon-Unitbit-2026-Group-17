import { Navigate, Outlet, useLocation } from 'react-router'
import Loading from '../components/Loading.jsx'
import ForbiddenPage from '../pages/ForbiddenPage.jsx'
import { isStaff, useAuth } from './authContext.js'

// Wraps every page that needs a login (see App.jsx). Not logged in: go to the login
// page, and remember this address so the login can come back to it.
export function RequireAuth() {
  const { user, loading } = useAuth()
  const location = useLocation()

  if (loading) {
    return <Loading />
  }
  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  }
  return <Outlet />
}

// Shows its content to staff only; volunteers get a "not available" page.
// This is only for a clear UI: the backend refuses the same actions with a 403 anyway.
export function StaffOnly({ children }) {
  const { user } = useAuth()
  return isStaff(user) ? children : <ForbiddenPage />
}
