import { createTheme } from '@mui/material/styles'

// A thick, dark focus ring, so keyboard users always see where they are.
// It is drawn just outside the element (outlineOffset), on the light page background.
const focusRing = {
  outline: '3px solid #0d47a1',
  outlineOffset: '2px',
}

export const theme = createTheme({
  palette: {
    // Dark blue: white text on it has a contrast ratio above 5:1 (WCAG AA needs 4.5:1).
    primary: { main: '#1565c0' },
  },
  typography: {
    // MUI's default base is 14px. 16 scales every text style up by 16/14,
    // so body text is about 18px: easier to read for older users.
    fontSize: 16,
    // Page headings use <Typography variant="h1">. MUI's default h1 (96px) is far too big.
    h1: { fontSize: '2rem', fontWeight: 600 },
    h2: { fontSize: '1.5rem', fontWeight: 600 },
    // Buttons in normal case instead of ALL CAPS, which is harder to read.
    button: { textTransform: 'none', fontWeight: 600 },
  },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        // Plain links (not MUI buttons) get the same focus ring.
        'a:focus-visible': focusRing,
      },
    },
    MuiButtonBase: {
      styleOverrides: {
        // Buttons, checkboxes, menu items etc. are all built on ButtonBase.
        // MUI adds the class Mui-focusVisible when they are focused with the keyboard.
        root: { '&.Mui-focusVisible': focusRing },
      },
    },
  },
})
