import { Link, Typography } from '@mui/material'
import { Link as RouterLink } from 'react-router'
import PageHeading from '../components/PageHeading.jsx'
import { labels } from '../labels.js'

// Shown for any address that doesn't match a page.
export default function NotFoundPage() {
  return (
    <>
      <PageHeading>{labels.pages.notFound}</PageHeading>
      <Typography gutterBottom>{labels.notFound.text}</Typography>
      {/* MUI's Link look, react-router's navigation (no full page reload). */}
      <Link component={RouterLink} to="/records">
        {labels.notFound.backToRecords}
      </Link>
    </>
  )
}
