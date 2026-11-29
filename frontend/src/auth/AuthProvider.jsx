import { useCallback, useEffect, useMemo, useState } from 'react'
import { api, onUnauthorized } from '../api/index.js'
import { AuthContext } from './authContext.js'

// Keeps track of who is logged in, for the whole app (see useAuth in authContext.js).
export default function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  // A token stored from before a page reload must first be checked with the backend.
  const [loading, setLoading] = useState(() => api.isLoggedIn())
  const [notice, setNotice] = useState(null)

  // Any 401 from the API means the login is no longer valid (e.g. the 8-hour token expired).
  // The API module has already removed the token. Forgetting the user here makes
  // RequireAuth show the login page, which returns to the same page after logging in.
  useEffect(() => {
    onUnauthorized(() => {
      setUser(null)
      setNotice('expired')
    })
    return () => onUnauthorized(null)
  }, [])

  // After a page reload: if a token is stored, ask the backend whose it is.
  useEffect(() => {
    if (!api.isLoggedIn()) {
      return
    }
    // `active` stops a late answer from changing state after this component is gone.
    let active = true
    api
      .getCurrentUser()
      .then((me) => active && setUser(me))
      // A 401 is handled above. Any other error (e.g. server down): stay logged out.
      .catch(() => {})
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [])

  // Throws the ApiError when the login fails; the login page shows the message.
  const login = useCallback(async (username, password) => {
    await api.login(username, password)
    const me = await api.getCurrentUser()
    setNotice(null)
    setUser(me)
  }, [])

  const logout = useCallback(() => {
    api.logout()
    setUser(null)
    setNotice('loggedOut')
  }, [])

  const value = useMemo(() => ({ user, loading, notice, login, logout }), [user, loading, notice, login, logout])

  // React 19: a context object can be used directly as its provider.
  return <AuthContext value={value}>{children}</AuthContext>
}
