import { Alert, Button, Link, Stack } from '@mui/material'
import { useEffect, useState } from 'react'
import { Link as RouterLink, useParams } from 'react-router'
import { api } from '../api/index.js'
import { isStaff, useAuth } from '../auth/authContext.js'
import DeleteRecordSection from '../components/DeleteRecordSection.jsx'
import Loading from '../components/Loading.jsx'
import RecordForm from '../components/RecordForm.jsx'
import PageHeading from '../components/PageHeading.jsx'
import { labels } from '../labels.js'
import { emptyValues, toFormValues } from '../recordForm.js'

// One page for both: /records/new (no id) and /records/:id/edit (id from the address).
export default function RecordFormPage() {
  const { id } = useParams()
  return (
    <>
      <PageHeading>{id ? labels.pages.editRecord : labels.pages.newRecord}</PageHeading>
      {/* key: opening another record starts a fresh form. */}
      {id ? <EditRecord key={id} id={id} /> : <RecordForm recordId={null} initialValues={emptyValues()} />}
    </>
  )
}

// Loads the record, then shows the form filled in with it (and, for staff, the Delete section).
function EditRecord({ id }) {
  const { user } = useAuth()
  const [attempt, setAttempt] = useState(0)
  const requestKey = `${id}#${attempt}`
  // The last answer and the load it belongs to; an older answer means "still loading".
  const [result, setResult] = useState({ key: null })

  useEffect(() => {
    let active = true
    api
      .getPensioner(id)
      .then((record) => active && setResult({ key: requestKey, record }))
      .catch((error) => active && setResult({ key: requestKey, error }))
    return () => {
      active = false
    }
  }, [id, requestKey])

  if (result.key !== requestKey) {
    return <Loading />
  }
  // 404: it doesn't exist, or it is another volunteer's record (the backend doesn't say which).
  if (result.error?.status === 404) {
    return (
      <Stack spacing={2} sx={{ alignItems: 'flex-start' }}>
        <Alert severity="warning">{labels.form.notFound}</Alert>
        <Link component={RouterLink} to="/records">
          {labels.notFound.backToRecords}
        </Link>
      </Stack>
    )
  }
  if (result.error) {
    return (
      <Alert
        severity="error"
        action={
          <Button color="inherit" onClick={() => setAttempt((n) => n + 1)}>
            {labels.records.retry}
          </Button>
        }
      >
        {labels.form.loadError}
      </Alert>
    )
  }
  return (
    <>
      <RecordForm recordId={id} initialValues={toFormValues(result.record)} status={result.record.status} />
      {/* Only for a clear UI: the backend refuses deletes from volunteers (403) anyway. */}
      {isStaff(user) && <DeleteRecordSection record={result.record} />}
    </>
  )
}
