import CssBaseline from '@mui/material/CssBaseline'
import { ThemeProvider } from '@mui/material/styles'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import App from './App.jsx'
import { theme } from './theme.js'

// Entry point: mounts the React app into <div id="root"> in index.html.
//  - StrictMode:    extra checks during development (no effect on what users see).
//  - ThemeProvider: makes our MUI theme (theme.js) available to every component.
//  - CssBaseline:   MUI's consistent base styles for all browsers.
//  - BrowserRouter: keeps the page in sync with the address bar.
createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </ThemeProvider>
  </StrictMode>,
)
