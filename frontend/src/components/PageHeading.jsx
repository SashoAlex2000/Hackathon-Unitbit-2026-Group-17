import { Typography } from '@mui/material'
import { useContext, useEffect, useRef } from 'react'
import { useLocation } from 'react-router'
import { labels } from '../labels.js'
import { LastPageContext } from './pageFocus.js'

// The page's main heading (<h1>). Every page uses it, because it also:
//  - sets the browser tab title, e.g. "Edit record – Pomogni Dnes";
//  - moves the keyboard focus to itself when the user goes to another page. In a single-page
//    app the browser doesn't load a new page, so without this a screen reader wouldn't notice
//    the change, and keyboard users would be left on the link they clicked.
// Not on the first page shown (the browser starts at the top anyway), and not when only the
// address's ?filters change on the same page (the focus stays on Search).
//   gutterBottom: space below the heading (off when it sits in a row with a button)
export default function PageHeading({ children, gutterBottom = true }) {
  const heading = useRef(null)
  const lastPageRef = useContext(LastPageContext)
  const { pathname } = useLocation()

  useEffect(() => {
    document.title = `${children} – ${labels.appName}`
    const previous = lastPageRef.current
    lastPageRef.current = pathname
    if (previous !== null && previous !== pathname) {
      heading.current?.focus()
    }
  }, [children, pathname, lastPageRef])

  return (
    // tabIndex={-1}: can be focused by the code above, but is not a Tab stop.
    <Typography ref={heading} variant="h1" tabIndex={-1} gutterBottom={gutterBottom} sx={{ '&:focus': { outline: 'none' } }}>
      {children}
    </Typography>
  )
}
