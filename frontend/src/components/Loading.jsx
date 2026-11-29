import { Box, CircularProgress, Typography } from '@mui/material'
import { labels } from '../labels.js'

// A spinner with visible text. role="status" makes screen readers announce "Loading…".
export default function Loading() {
  return (
    <Box role="status" sx={{ display: 'flex', alignItems: 'center', gap: 2, py: 4 }}>
      <CircularProgress size={28} aria-hidden="true" />
      <Typography>{labels.loading}</Typography>
    </Box>
  )
}
