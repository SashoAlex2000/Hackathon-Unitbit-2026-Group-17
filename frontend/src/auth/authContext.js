import { createContext, useContext } from 'react'

// A React "context" makes a value available to every component below its provider,
// without passing it down through props. This one holds the login state; AuthProvider.jsx fills it.
export const AuthContext = createContext(null)

// In any component:  const { user, login, logout } = useAuth()
//   user:    null (not logged in) or { id, username, full_name, role }
//   loading: true while checking a stored token with the backend (after a page reload)
//   notice:  why the login page is shown: 'expired', 'loggedOut' or null
export function useAuth() {
  return useContext(AuthContext)
}

// Only for showing or hiding parts of the UI. The backend enforces the real permissions.
export function isStaff(user) {
  return user?.role === 'staff'
}
