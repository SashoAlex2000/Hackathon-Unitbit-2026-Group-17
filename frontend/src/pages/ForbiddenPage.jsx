import { Link, Typography } from '@mui/material'
import { Link as RouterLink } from 'react-router'
import PageHeading from '../components/PageHeading.jsx'
import { labels } from '../labels.js'

// Shown when a volunteer opens a staff-only page (e.g. by typing /export).
export default function ForbiddenPage() {
  return (
    <>
      <PageHeading>{labels.pages.forbidden}</PageHeading>
      <Typography gutterBottom>{labels.forbidden.text}</Typography>
      <Link component={RouterLink} to="/records">
        {labels.notFound.backToRecords}
      </Link>
    </>
  )
}
