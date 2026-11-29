import { AppBar, Box, Button, Container, Link, Toolbar, Typography } from '@mui/material'
import { useRef } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router'
import { isStaff, useAuth } from '../auth/authContext.js'
import { labels } from '../labels.js'
import { LastPageContext } from './pageFocus.js'

// The frame around every page: skip link, header with navigation, and <main>.
// <Outlet /> is where react-router renders the page for the current address.
export default function Layout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  // The path of the last page shown (see PageHeading), kept while the user moves between pages.
  const lastPageRef = useRef(null)

  function handleLogout() {
    logout()
    navigate('/login', { replace: true })
  }

  return (
    <>
      <SkipLink />
      {/* AppBar renders a <header> element. */}
      <AppBar position="static" color="inherit" elevation={0} sx={{ borderBottom: 1, borderColor: 'divider' }}>
        <Toolbar sx={{ gap: 3, flexWrap: 'wrap', py: 1 }}>
          <Typography component="p" sx={{ fontWeight: 700, fontSize: '1.25rem' }}>
            {labels.appName}
          </Typography>

          {/* Navigation and the user's name only once someone is logged in. */}
          {user && (
            <>
              <Box component="nav" aria-label={labels.nav.label}>
                <Box component="ul" sx={{ display: 'flex', gap: 1, m: 0, p: 0, listStyle: 'none' }}>
                  <li>
                    <NavButton to="/records">{labels.nav.records}</NavButton>
                  </li>
                  {/* Hidden for volunteers. Only UX: the backend refuses export for them anyway. */}
                  {isStaff(user) && (
                    <li>
                      <NavButton to="/export">{labels.nav.export}</NavButton>
                    </li>
                  )}
                </Box>
              </Box>

              <Box sx={{ ml: 'auto', display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
                <Typography>
                  {/* lang="bg": screen readers pronounce the name with a Bulgarian voice. */}
                  <span lang="bg">{user.full_name}</span> ({labels.roles[user.role] ?? user.role})
                </Typography>
                <Button variant="outlined" onClick={handleLogout}>
                  {labels.header.logout}
                </Button>
              </Box>
            </>
          )}
        </Toolbar>
      </AppBar>

      {/* tabIndex={-1} lets the skip link move keyboard focus here. */}
      <Container component="main" id="main" tabIndex={-1} maxWidth="lg" sx={{ py: 4, '&:focus': { outline: 'none' } }}>
        <LastPageContext value={lastPageRef}>
          <Outlet />
        </LastPageContext>
      </Container>
    </>
  )
}

// The first thing a keyboard user reaches with Tab. Hidden above the page until focused.
function SkipLink() {
  return (
    <Link
      href="#main"
      sx={{
        position: 'absolute',
        left: 8,
        top: 8,
        zIndex: 'tooltip',
        px: 2,
        py: 1,
        bgcolor: 'background.paper',
        transform: 'translateY(-200%)',
        '&:focus': { transform: 'none' },
      }}
    >
      {labels.skipToContent}
    </Link>
  )
}

// A navigation link that looks like a button. NavLink adds aria-current="page" to the
// link for the current page, so screen readers announce it. It is shown as underlined
// bold text, not only by colour.
function NavButton({ to, children }) {
  return (
    <Button
      component={NavLink}
      to={to}
      size="large"
      sx={{
        '&[aria-current="page"]': {
          textDecoration: 'underline',
          textDecorationThickness: 3,
          textUnderlineOffset: 6,
        },
      }}
    >
      {children}
    </Button>
  )
}
