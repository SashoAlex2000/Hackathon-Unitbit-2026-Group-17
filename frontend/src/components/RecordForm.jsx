import {
  Alert,
  Box,
  Button,
  Checkbox,
  FormControl,
  FormControlLabel,
  FormGroup,
  FormHelperText,
  FormLabel,
  Stack,
  TextField,
  Typography,
} from '@mui/material'
import { useState } from 'react'
import { Link as RouterLink, useLocation, useNavigate } from 'react-router'
import { api } from '../api/index.js'
import { isStaff, useAuth } from '../auth/authContext.js'
import { labels } from '../labels.js'
import { errorsWithoutField, firstErrorInputId, HELP_REASONS, MAX_LENGTH, validateRecord } from '../recordForm.js'
import { useFocusAfterRender } from '../useFocusAfterRender.js'
import ScheduleEditor from './ScheduleEditor.jsx'

const text = labels.form

// A failed save (an ApiError, other than 422 and 401) -> a message for the top of the form.
function saveErrorMessage(error) {
  if (error?.status === 0) {
    return text.serverUnreachable
  }
  if (error?.status === 404) {
    return text.notFound
  }
  if (error?.status === 403) {
    // The backend says what isn't allowed, e.g. "Only staff can change consent".
    return error.message
  }
  return text.saveFailed
}

// Fields holding Bulgarian text: lang="bg", so screen readers read them with a Bulgarian voice.
const BULGARIAN_FIELDS = new Set(['full_name', 'address', 'city', 'notes'])

const withoutKeys = (object, shouldRemove) =>
  Object.fromEntries(Object.entries(object).filter(([key]) => !shouldRemove(key)))

// The add/edit form.
//   recordId:      null for a new record
//   initialValues: the starting values (see emptyValues / toFormValues in recordForm.js)
//   status:        the record's status, shown when editing
export default function RecordForm({ recordId, initialValues, status }) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  // The list (with its filters) the user came from; the form returns there.
  const backTo = location.state?.back ?? '/records'
  // Only staff record consent (partner NGOs collect it). The backend refuses it from volunteers.
  const canEditConsent = isStaff(user)

  const [values, setValues] = useState(initialValues)
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState(null)
  const [saving, setSaving] = useState(false)
  const focusLater = useFocusAfterRender()

  function setField(field, value) {
    setValues((current) => ({ ...current, [field]: value }))
    // The user is fixing this field, so its message goes away.
    setErrors((current) => withoutKeys(current, (key) => key === field))
  }

  function setSchedule(rows) {
    setValues((current) => ({ ...current, schedule: rows }))
    // Rows may have moved, so their old messages no longer fit.
    setErrors((current) => withoutKeys(current, (key) => key.startsWith('schedule')))
  }

  function toggleReason(reason, checked) {
    const chosen = checked ? [...values.help_reasons, reason] : values.help_reasons.filter((r) => r !== reason)
    setField('help_reasons', HELP_REASONS.filter((r) => chosen.includes(r)))
  }

  // Show the messages and move the focus to the first field to fix (or to the message on top).
  function showErrors(found) {
    setErrors(found)
    setFormError(text.fixErrors)
    focusLater(firstErrorInputId(found, values) ?? 'form-error')
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (saving) {
      return
    }
    const found = validateRecord(values)
    if (Object.keys(found).length > 0) {
      showErrors(found)
      return
    }

    setErrors({})
    setFormError(null)
    setSaving(true)
    try {
      if (recordId) {
        await api.updatePensioner(recordId, values)
      } else {
        await api.createPensioner(values)
      }
      navigate(backTo, { state: { notice: 'saved' } })
    } catch (error) {
      setSaving(false)
      if (error.status === 422) {
        // The backend's checks: shown next to the matching fields, like the browser's own.
        showErrors(error.fieldErrors)
      } else if (error.status !== 401) {
        // (On a 401 the app goes to the login page by itself.)
        setFormError(saveErrorMessage(error))
        focusLater('form-error')
      }
    }
  }

  const unplacedErrors = errorsWithoutField(errors, values)
  const consentText = !recordId ? text.consentNotRecorded : values.consent_given ? text.consentGiven : text.consentNotGiven

  // Props shared by the text fields: value, change handler, error state and message.
  const field = (name, id, extra = {}) => ({
    id,
    value: values[name],
    onChange: (event) => setField(name, event.target.value),
    error: Boolean(errors[name]),
    helperText: errors[name],
    slotProps: { htmlInput: { maxLength: MAX_LENGTH[name], lang: BULGARIAN_FIELDS.has(name) ? 'bg' : undefined } },
    ...extra,
  })

  return (
    // noValidate: our own messages under the fields, instead of the browser's pop-ups.
    <Box component="form" noValidate onSubmit={handleSubmit} sx={{ maxWidth: 760 }}>
      <Stack spacing={3}>
        <Typography>{text.requiredNote}</Typography>

        {/* tabIndex -1: the focus can be moved here, so the message is read out. */}
        {formError && (
          <Alert severity="error" id="form-error" tabIndex={-1}>
            {formError}
            {unplacedErrors.length > 0 && (
              <Box component="ul" sx={{ m: 0, pl: 2.5 }}>
                {unplacedErrors.map((message) => (
                  <li key={message}>{message}</li>
                ))}
              </Box>
            )}
          </Alert>
        )}

        {/* required: adds the * and tells screen readers the field is required.
            helperText is linked to its input (aria-describedby); error sets aria-invalid. */}
        <TextField label={text.fullName} required {...field('full_name', 'record-full-name')} />
        <TextField label={text.address} required {...field('address', 'record-address')} />
        <TextField label={text.city} required {...field('city', 'record-city')} sx={{ maxWidth: 360 }} />
        <TextField
          label={text.phone}
          type="tel"
          {...field('phone', 'record-phone', { helperText: errors.phone ?? text.phoneHint })}
          sx={{ maxWidth: 360 }}
        />

        {/* Checkboxes in a fieldset: screen readers say "Help needed" before each choice. */}
        <FormControl component="fieldset" required error={Boolean(errors.help_reasons)} aria-describedby="help-reasons-hint">
          <FormLabel component="legend">{text.helpReasons}</FormLabel>
          <FormGroup row>
            {HELP_REASONS.map((reason) => (
              <FormControlLabel
                key={reason}
                label={labels.helpReasons[reason]}
                control={
                  <Checkbox
                    id={`record-help-${reason}`}
                    checked={values.help_reasons.includes(reason)}
                    onChange={(event) => toggleReason(reason, event.target.checked)}
                  />
                }
              />
            ))}
          </FormGroup>
          <FormHelperText id="help-reasons-hint">{errors.help_reasons ?? text.helpReasonsHint}</FormHelperText>
        </FormControl>

        <ScheduleEditor rows={values.schedule} errors={errors} onChange={setSchedule} />

        <TextField label={text.notes} multiline minRows={3} {...field('notes', 'record-notes')} />

        {canEditConsent ? (
          <FormControl error={Boolean(errors.consent_given)}>
            <FormControlLabel
              label={text.consent}
              control={
                <Checkbox
                  id="record-consent"
                  checked={values.consent_given}
                  onChange={(event) => setField('consent_given', event.target.checked)}
                  slotProps={{ input: { 'aria-describedby': 'consent-hint' } }}
                />
              }
            />
            <FormHelperText id="consent-hint" sx={{ mt: 0 }}>
              {errors.consent_given ?? text.consentHint}
            </FormHelperText>
          </FormControl>
        ) : (
          // Volunteers see consent, but can't change it. The form sends the value unchanged.
          <Box>
            <Typography>
              <strong>{text.consentLabel}:</strong> {consentText}
            </Typography>
            <FormHelperText>{text.consentStaffOnly}</FormHelperText>
          </Box>
        )}

        {status && (
          <Typography>
            <strong>{text.status}:</strong> {labels.statuses[status] ?? status}
          </Typography>
        )}

        <Stack direction="row" spacing={2}>
          <Button type="submit" variant="contained" size="large">
            {saving ? text.saving : text.save}
          </Button>
          <Button component={RouterLink} to={backTo} variant="outlined" size="large">
            {text.cancel}
          </Button>
        </Stack>
      </Stack>
    </Box>
  )
}
