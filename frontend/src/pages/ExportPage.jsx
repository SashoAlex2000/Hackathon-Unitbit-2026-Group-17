import { Alert, Box, FormControl, FormControlLabel, FormLabel, Radio, RadioGroup, Typography } from '@mui/material'
import { useEffect, useState } from 'react'
import { api } from '../api/index.js'
import PageHeading from '../components/PageHeading.jsx'
import RecordFilters from '../components/RecordFilters.jsx'
import { saveFile } from '../download.js'
import { cityOptions } from '../format.js'
import { labels } from '../labels.js'
import { NO_FILTERS } from '../recordFilters.js'

const text = labels.export

// A failed export (an ApiError, other than 401) -> { severity, message } for the result line.
function failureMessage(error) {
  if (error?.status === 404) {
    return { severity: 'warning', message: text.noneMatch }
  }
  if (error?.status === 0) {
    return { severity: 'error', message: text.serverUnreachable }
  }
  if (error?.status === 403) {
    return { severity: 'error', message: error.message }
  }
  return { severity: 'error', message: text.failed }
}

// Staff only (see StaffOnly in App.jsx; the backend refuses volunteers with 403 anyway).
export default function ExportPage() {
  const [cities, setCities] = useState([])
  const [format, setFormat] = useState('xlsx')
  const [exporting, setExporting] = useState(false)
  // The outcome of the last export: { severity, message }, shown under the form.
  const [outcome, setOutcome] = useState(null)

  // The cities for the dropdown, as on the records list.
  useEffect(() => {
    let active = true
    api
      .listPensioners()
      .then((all) => active && setCities(cityOptions(all)))
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  async function runExport(filters) {
    if (exporting) {
      return
    }
    setExporting(true)
    setOutcome(null)
    try {
      const { blob, filename, count } = await api.exportPensioners(filters, format)
      saveFile(blob, filename)
      setOutcome({ severity: 'success', message: text.done(count, filename) })
    } catch (error) {
      // (On a 401 the app goes to the login page by itself.)
      if (error.status !== 401) {
        setOutcome(failureMessage(error))
      }
    } finally {
      setExporting(false)
    }
  }

  return (
    <>
      <PageHeading>{labels.pages.export}</PageHeading>
      <Typography gutterBottom>{text.intro}</Typography>
      <Alert severity="info" sx={{ mb: 3, maxWidth: 760 }}>
        {text.rules}
      </Alert>

      <RecordFilters
        initial={NO_FILTERS}
        cities={cities}
        onSearch={runExport}
        onClear={() => setOutcome(null)}
        submitLabel={exporting ? text.exporting : text.download}
        formLabel={text.formLabel}
        isSearch={false}
      >
        {/* Radio buttons in a fieldset: screen readers say "File format" before each choice. */}
        <FormControl component="fieldset" sx={{ minWidth: 260 }}>
          <FormLabel component="legend">{text.format}</FormLabel>
          <RadioGroup name="format" value={format} onChange={(event) => setFormat(event.target.value)}>
            <FormControlLabel value="xlsx" control={<Radio />} label={text.xlsx} />
            <FormControlLabel value="csv" control={<Radio />} label={text.csv} />
          </RadioGroup>
        </FormControl>
      </RecordFilters>

      {/* Always present, so screen readers announce the outcome when it appears.
          role="none" on the Alert: it would otherwise be a second live region and be read twice. */}
      <Box role="status" sx={{ maxWidth: 760 }}>
        {outcome && (
          <Alert severity={outcome.severity} role="none">
            {outcome.message}
          </Alert>
        )}
      </Box>
    </>
  )
}
