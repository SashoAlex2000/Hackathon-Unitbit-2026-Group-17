import { Alert, Box, Button, CircularProgress, Stack, Typography } from '@mui/material'
import { useEffect, useState } from 'react'
import { Link as RouterLink, useLocation, useSearchParams } from 'react-router'
import { api } from '../api/index.js'
import { isStaff, useAuth } from '../auth/authContext.js'
import RecordFilters from '../components/RecordFilters.jsx'
import RecordsTable from '../components/RecordsTable.jsx'
import { cityOptions } from '../format.js'
import PageHeading from '../components/PageHeading.jsx'
import { labels } from '../labels.js'
import { filtersFromParams, paramsFromFilters } from '../recordFilters.js'

// The records list. The applied filters live in the address (/records?city=София&status=new),
// so a page reload, the Back button or a shared link keep them.
export default function RecordsPage() {
  const { user } = useAuth()
  const location = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()
  const filtersKey = searchParams.toString()

  // Increased by "Try again", which makes the effect below load again.
  const [attempt, setAttempt] = useState(0)
  // Which load the page wants now: these filters, this attempt.
  const requestKey = `${filtersKey}#${attempt}`

  // The last answer, and the load it belongs to. While it belongs to an older load,
  // the page is loading (worked out here, rather than kept as separate state).
  const [result, setResult] = useState({ key: null, ok: false, records: [] })
  const status = result.key !== requestKey ? 'loading' : result.ok ? 'ready' : 'error'
  const records = result.records

  const notices = { saved: labels.form.saved, deleted: labels.delete.deleted }
  const notice = notices[location.state?.notice]

  const [cities, setCities] = useState([])

  // Load the records whenever the filters in the address change (or on "Try again").
  useEffect(() => {
    let active = true
    const filters = filtersFromParams(new URLSearchParams(filtersKey))
    api
      .listPensioners(filters)
      .then((loaded) => active && setResult({ key: requestKey, ok: true, records: loaded }))
      .catch(() => active && setResult({ key: requestKey, ok: false, records: [] }))
    // If the filters change again before the answer arrives, the old answer is ignored.
    return () => {
      active = false
    }
  }, [filtersKey, requestKey])

  // The cities for the dropdown: from all the records this user can see (no filters), once.
  useEffect(() => {
    let active = true
    api
      .listPensioners()
      .then((all) => active && setCities(cityOptions(all)))
      // Without the list the dropdown still works, with "All cities" only.
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  return (
    <>
      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 2, mb: 3 }}>
        <PageHeading gutterBottom={false}>{labels.pages.records}</PageHeading>
        <Button
          component={RouterLink}
          to="/records/new"
          state={{ back: location.pathname + location.search }}
          variant="contained"
          size="large"
        >
          {labels.records.newRecord}
        </Button>
      </Stack>

      {/* After a record was saved or deleted and the app came back here. role="status": read out politely. */}
      {notice && (
        <Alert severity="success" role="status" sx={{ mb: 3 }}>
          {notice}
        </Alert>
      )}

      <RecordFilters
        initial={filtersFromParams(searchParams)}
        cities={cities}
        onSearch={(chosen) => setSearchParams(paramsFromFilters(chosen))}
        onClear={() => setSearchParams([])}
      />

      {/* A status line that is always there, so screen readers announce each change:
          "Loading…", then "8 records". */}
      <Box role="status" sx={{ display: 'flex', alignItems: 'center', gap: 1.5, minHeight: 40, mb: 1 }}>
        {status === 'loading' && <CircularProgress size={22} aria-hidden="true" />}
        <Typography sx={{ fontWeight: 600 }}>
          {status === 'loading' && labels.loading}
          {status === 'ready' && labels.records.count(records.length)}
        </Typography>
      </Box>

      {status === 'error' && (
        <Alert
          severity="error"
          action={
            <Button color="inherit" onClick={() => setAttempt((n) => n + 1)}>
              {labels.records.retry}
            </Button>
          }
        >
          {labels.records.loadError}
        </Alert>
      )}

      {status === 'ready' && records.length === 0 && <Typography>{labels.records.empty}</Typography>}
      {status === 'ready' && records.length > 0 && <RecordsTable records={records} showCreatedBy={isStaff(user)} />}
    </>
  )
}
