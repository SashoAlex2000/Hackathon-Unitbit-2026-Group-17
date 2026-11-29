import { Alert, Box, Button, Stack, TextField } from '@mui/material'
import { useRef, useState } from 'react'
import { Navigate, useLocation } from 'react-router'
import { useAuth } from '../auth/authContext.js'
import PageHeading from '../components/PageHeading.jsx'
import { labels } from '../labels.js'

// Turns a failed login (an ApiError) into a message for the user.
function loginErrorMessage(error) {
  if (error?.status === 401) {
    return labels.login.wrongCredentials
  }
  if (error?.status === 0) {
    return labels.login.serverUnreachable
  }
  return labels.login.failed
}

export default function LoginPage() {
  const { user, notice, login } = useAuth()
  const location = useLocation()

  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  // Messages under the fields (empty fields), and the message above the form (login failed).
  const [fieldErrors, setFieldErrors] = useState({})
  const [formError, setFormError] = useState(null)
  const [submitting, setSubmitting] = useState(false)

  const usernameInput = useRef(null)
  const passwordInput = useRef(null)

  // Logged in (also right after a successful login): go to the page that was asked for.
  if (user) {
    const from = location.state?.from
    return <Navigate to={from && from !== '/login' ? from : '/records'} replace />
  }

  async function handleSubmit(event) {
    // Stop the browser's own form submit (a full page reload); React handles it instead.
    event.preventDefault()
    if (submitting) {
      return
    }

    const errors = {}
    if (!username.trim()) {
      errors.username = labels.login.usernameRequired
    }
    if (!password) {
      errors.password = labels.login.passwordRequired
    }
    setFieldErrors(errors)
    setFormError(null)
    if (errors.username || errors.password) {
      // Put the keyboard focus on the first field to fix.
      const firstInvalid = errors.username ? usernameInput : passwordInput
      firstInvalid.current.focus()
      return
    }

    setSubmitting(true)
    try {
      await login(username.trim(), password)
      // Success: `user` is now set, and the check at the top redirects.
    } catch (error) {
      setFormError(loginErrorMessage(error))
      setPassword('')
      setSubmitting(false)
      passwordInput.current.focus()
    }
  }

  return (
    <Box sx={{ maxWidth: 420 }}>
      <PageHeading>{labels.pages.login}</PageHeading>

      {/* noValidate: we show our own messages under the fields instead of the browser's pop-ups. */}
      <Box component="form" noValidate onSubmit={handleSubmit}>
        <Stack spacing={3}>
          {/* MUI's Alert has role="alert": screen readers read it out as soon as it appears. */}
          {formError && <Alert severity="error">{formError}</Alert>}
          {!formError && notice === 'expired' && <Alert severity="warning">{labels.login.sessionExpired}</Alert>}
          {!formError && notice === 'loggedOut' && <Alert severity="info">{labels.login.loggedOut}</Alert>}

          {/* helperText is linked to its input with aria-describedby; error sets aria-invalid. */}
          <TextField
            id="login-username"
            label={labels.login.username}
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            autoComplete="username"
            required
            error={Boolean(fieldErrors.username)}
            helperText={fieldErrors.username}
            inputRef={usernameInput}
          />
          <TextField
            id="login-password"
            label={labels.login.password}
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="current-password"
            required
            error={Boolean(fieldErrors.password)}
            helperText={fieldErrors.password}
            inputRef={passwordInput}
          />
          <Button type="submit" variant="contained" size="large">
            {submitting ? labels.login.submitting : labels.login.submit}
          </Button>
        </Stack>
      </Box>
    </Box>
  )
}
