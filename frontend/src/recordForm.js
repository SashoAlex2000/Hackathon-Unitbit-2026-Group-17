// The add/edit form's logic, kept apart from the components so it is easy to test.
// Error keys are the same as the backend's 422 field names ('full_name', 'schedule.0.end', ...),
// so the browser's own checks and the backend's errors are shown in the same places.
import { labels } from './labels.js'

export const DAYS = Object.keys(labels.days) // ['mon', ..., 'sun']
export const HELP_REASONS = Object.keys(labels.helpReasons)

// The backend's limits (its PensionerIn schema).
export const MAX_LENGTH = { full_name: 200, address: 300, city: 100, phone: 30, notes: 2000 }
const PHONE_PATTERN = /^[0-9+()\- ]+$/

// Each schedule row gets a local `key`, so React can keep track of rows when one is removed.
// It is never sent: toPensionerInput (src/api) keeps only day, start and end.
let rowCounter = 0
export function newScheduleRow(day = 'mon') {
  rowCounter += 1
  return { key: `row-${rowCounter}`, day, start: '', end: '' }
}

export function emptyValues() {
  return {
    full_name: '',
    address: '',
    city: '',
    phone: '',
    help_reasons: [],
    schedule: [],
    notes: '',
    consent_given: false,
  }
}

// A record from the backend -> form values (text fields can't hold null).
export function toFormValues(record) {
  return {
    full_name: record.full_name,
    address: record.address,
    city: record.city,
    phone: record.phone ?? '',
    help_reasons: [...record.help_reasons],
    schedule: record.schedule.map((slot) => ({ ...newScheduleRow(slot.day), start: slot.start, end: slot.end })),
    notes: record.notes ?? '',
    consent_given: record.consent_given,
  }
}

// The browser's checks, only to help the user: the backend checks everything again.
// Returns { fieldKey: message }; empty when everything is fine.
export function validateRecord(values) {
  const errors = {}
  const text = labels.form.errors

  const required = { full_name: text.fullNameRequired, address: text.addressRequired, city: text.cityRequired }
  for (const [field, message] of Object.entries(required)) {
    if (!values[field].trim()) {
      errors[field] = message
    }
  }
  for (const [field, max] of Object.entries(MAX_LENGTH)) {
    if (!errors[field] && values[field].trim().length > max) {
      errors[field] = text.tooLong(max)
    }
  }
  if (values.phone.trim() && !errors.phone && !PHONE_PATTERN.test(values.phone.trim())) {
    errors.phone = text.phoneCharacters
  }
  if (values.help_reasons.length === 0) {
    errors.help_reasons = text.helpReasonsRequired
  }
  values.schedule.forEach((row, i) => {
    if (!row.start) {
      errors[`schedule.${i}.start`] = text.startRequired
    }
    if (!row.end) {
      errors[`schedule.${i}.end`] = text.endRequired
    } else if (row.start && row.end <= row.start) {
      // "HH:MM" text compares correctly.
      errors[`schedule.${i}.end`] = text.endBeforeStart
    }
  })
  return errors
}

// ---- Where each error is shown, and where the focus goes -------------------

// The id of the input that shows (and gets focus for) an error key.
export function inputIdFor(key) {
  const fixed = {
    full_name: 'record-full-name',
    address: 'record-address',
    city: 'record-city',
    phone: 'record-phone',
    help_reasons: `record-help-${HELP_REASONS[0]}`,
    schedule: 'schedule-add',
    notes: 'record-notes',
    consent_given: 'record-consent',
  }
  if (key in fixed) {
    return fixed[key]
  }
  // 'schedule.2.start' -> 'schedule-2-start'. A whole-row error ('schedule.2', e.g. from the
  // backend: "start must be before end") is shown at the row's end time.
  const match = /^schedule\.(\d+)(?:\.(day|start|end))?$/.exec(key)
  if (match) {
    return `schedule-${match[1]}-${match[2] ?? 'end'}`
  }
  return null
}

// The error keys in the order the fields appear on the page.
function keysInPageOrder(values) {
  const rows = values.schedule.flatMap((_, i) => [`schedule.${i}.day`, `schedule.${i}.start`, `schedule.${i}`, `schedule.${i}.end`])
  return ['full_name', 'address', 'city', 'phone', 'help_reasons', 'schedule', ...rows, 'notes', 'consent_given']
}

// The id of the first input with an error (top to bottom), or null.
export function firstErrorInputId(errors, values) {
  const first = keysInPageOrder(values).find((key) => key in errors)
  return first ? inputIdFor(first) : null
}

// Errors that no field on the form can show (e.g. an unexpected backend field): shown at the top.
export function errorsWithoutField(errors, values) {
  const shown = new Set(keysInPageOrder(values))
  return Object.entries(errors)
    .filter(([key]) => !shown.has(key))
    .map(([, message]) => message)
}
