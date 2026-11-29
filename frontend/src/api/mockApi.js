// A stand-in for the backend, for working on screens without it (npm run dev:mock).
// Same functions as realApi.js, with the same results and the same errors
// (401, 403, 404, 422), but on data kept in memory. A page reload starts again
// from mockData.js. Log in as staff / volunteer1 / volunteer2 to see each role.

import {
  ApiError,
  clearToken,
  fieldErrorsFromDetail,
  getToken,
  handleUnauthorized,
  setToken,
} from './http.js'
import { MOCK_PASSWORD, mockPensioners, mockUsers } from './mockData.js'
import { toPensionerInput } from './pensionerInput.js'

// A short pause, like a real network, so loading states can be seen. None in tests.
const DELAY_MS = import.meta.env.MODE === 'test' ? 0 : 300

let pensioners = []
let nextId = 1

// Puts the data back to the start. Runs once on load; tests call it before each test.
export function resetMockData() {
  pensioners = structuredClone(mockPensioners)
  nextId = Math.max(...pensioners.map((p) => p.id)) + 1
}
resetMockData()

// Runs `work` after the delay. Returns a copy of the result, so screens can't change the
// stored data by accident. Export files are built fresh on every call, so they need no copy
// (and a file Blob can't be copied this way).
async function respond(work, { copy = true } = {}) {
  await new Promise((resolve) => setTimeout(resolve, DELAY_MS))
  const result = work()
  return copy && result !== undefined ? structuredClone(result) : result
}

// ---- Who is logged in ------------------------------------------------------

const tokenFor = (user) => `mock-token-${user.username}`

function currentUser() {
  const token = getToken()
  const user = token && mockUsers.find((u) => tokenFor(u) === token)
  if (!user) {
    handleUnauthorized()
    throw new ApiError(401, 'Not authenticated')
  }
  return user
}

const summaryOf = ({ id, username, full_name }) => ({ id, username, full_name })

function requireStaff(user) {
  if (user.role !== 'staff') {
    throw new ApiError(403, 'Not allowed for your role')
  }
}

// Volunteers see only their own records. Someone else's record is a 404, not a 403,
// so record ids can't be probed (the backend's rule).
function canSee(user, record) {
  return user.role === 'staff' || record.created_by.id === user.id
}

function findVisible(user, id) {
  const record = pensioners.find((p) => p.id === Number(id))
  if (!record || !canSee(user, record)) {
    throw new ApiError(404, 'Pensioner not found')
  }
  return record
}

// ---- Validation, with the backend's messages -------------------------------

function cleanInput(record) {
  const input = toPensionerInput(record)
  const trim = (value) => (typeof value === 'string' ? value.trim() : value)
  const blankToNull = (value) => (typeof value === 'string' && !value.trim() ? null : trim(value))
  return {
    ...input,
    full_name: trim(input.full_name),
    address: trim(input.address),
    city: trim(input.city),
    phone: blankToNull(input.phone),
    notes: blankToNull(input.notes),
  }
}

// Digits, spaces and + - ( ) only (the backend's rule).
const PHONE_PATTERN = /^[0-9+()\- ]+$/

// Two slots on the same day overlap if the later one starts before the earlier one ends.
// Slots that only touch (10:00-12:00 and 12:00-14:00) are fine. Same message as the backend.
function findOverlap(schedule) {
  const ordered = [...schedule].sort((a, b) => a.day.localeCompare(b.day) || a.start.localeCompare(b.start))
  for (let i = 1; i < ordered.length; i++) {
    const [previous, current] = [ordered[i - 1], ordered[i]]
    if (current.day === previous.day && current.start < previous.end) {
      return `overlapping slots on ${current.day}: ${previous.start}-${previous.end} and ${current.start}-${current.end}`
    }
  }
  return null
}

// Consent is collected by the partner NGOs and reported to the law department, so only staff
// record it. A volunteer must send the current value (false for a new record), otherwise 403.
function checkConsentChange(user, current, requested) {
  if (requested !== current && user.role !== 'staff') {
    throw new ApiError(403, 'Only staff can change consent')
  }
}

// Throws a 422 in the same shape as the backend (built from a FastAPI-style detail list).
function validate(input) {
  const detail = []
  for (const field of ['full_name', 'address', 'city']) {
    if (input[field] === undefined || input[field] === null) {
      detail.push({ loc: ['body', field], msg: 'Field required' })
    } else if (input[field] === '') {
      detail.push({ loc: ['body', field], msg: 'String should have at least 1 character' })
    }
  }
  if (input.help_reasons.length === 0) {
    detail.push({ loc: ['body', 'help_reasons'], msg: 'List should have at least 1 item after validation, not 0' })
  }
  if (input.phone !== null && !PHONE_PATTERN.test(input.phone)) {
    detail.push({ loc: ['body', 'phone'], msg: String.raw`String should match pattern '^[0-9+()\- ]+$'` })
  }
  input.schedule.forEach((slot, index) => {
    // "HH:MM" strings compare correctly as text.
    if (!(slot.start < slot.end)) {
      detail.push({ loc: ['body', 'schedule', index], msg: 'Value error, start must be before end' })
    }
  })
  const overlap = findOverlap(input.schedule)
  if (overlap) {
    detail.push({ loc: ['body', 'schedule'], msg: `Value error, ${overlap}` })
  }
  if (detail.length > 0) {
    throw new ApiError(422, 'Some fields are not valid', fieldErrorsFromDetail(detail))
  }
}

// ---- Login ----------------------------------------------------------------

export function login(username, password) {
  return respond(() => {
    const user = mockUsers.find((u) => u.username === username)
    if (!user || password !== MOCK_PASSWORD) {
      throw new ApiError(401, 'Incorrect username or password')
    }
    setToken(tokenFor(user))
  })
}

export function logout() {
  clearToken()
}

export function isLoggedIn() {
  return getToken() !== null
}

export function getCurrentUser() {
  return respond(() => currentUser())
}

// ---- Pensioner records -----------------------------------------------------

const newestFirst = (a, b) => b.created_at.localeCompare(a.created_at) || b.id - a.id

function visibleRecords(user, filters) {
  const city = filters.city?.trim().toLowerCase()
  const q = filters.q?.trim().toLowerCase()
  return pensioners
    .filter((p) => canSee(user, p))
    .filter((p) => !city || p.city.toLowerCase() === city)
    .filter((p) => !filters.help_reason || p.help_reasons.includes(filters.help_reason))
    .filter((p) => !filters.status || p.status === filters.status)
    .filter((p) => !q || p.full_name.toLowerCase().includes(q))
    .sort(newestFirst)
}

export function listPensioners(filters = {}) {
  return respond(() => visibleRecords(currentUser(), filters))
}

export function getPensioner(id) {
  return respond(() => findVisible(currentUser(), id))
}

export function createPensioner(record) {
  return respond(() => {
    const user = currentUser()
    const input = cleanInput(record)
    validate(input)
    checkConsentChange(user, false, input.consent_given)
    const now = new Date().toISOString()
    const created = {
      id: nextId++,
      ...input,
      status: 'new',
      created_by: summaryOf(user),
      updated_by: summaryOf(user),
      created_at: now,
      updated_at: now,
    }
    pensioners.push(created)
    return created
  })
}

export function updatePensioner(id, record) {
  return respond(() => {
    const user = currentUser()
    const existing = findVisible(user, id)
    const input = cleanInput(record)
    validate(input)
    checkConsentChange(user, existing.consent_given, input.consent_given)
    Object.assign(existing, input, { updated_by: summaryOf(user), updated_at: new Date().toISOString() })
    return existing
  })
}

export function deletePensioner(id) {
  return respond(() => {
    const user = currentUser()
    requireStaff(user)
    const existing = findVisible(user, id)
    pensioners = pensioners.filter((p) => p !== existing)
    return null
  })
}

// ---- Export (staff only) ---------------------------------------------------
// Like the backend: all matching records (also without consent), 404 when none match, and the
// exported records are marked as "exported". The mock can only make CSV (UTF-8 with BOM and ";"
// separators, so Excel opens Cyrillic text correctly), whatever format is asked for.

function csvFile(rows, filename) {
  const cell = (value) => `"${String(value ?? '').replaceAll('"', '""')}"`
  const text = rows.map((row) => row.map(cell).join(';')).join('\r\n')
  return { blob: new Blob(['\uFEFF' + text], { type: 'text/csv;charset=utf-8' }), filename }
}

const CSV_HEADER = ['id', 'full_name', 'address', 'city', 'phone', 'help_reasons', 'consent_given', 'status']
const csvRow = (p) => [p.id, p.full_name, p.address, p.city, p.phone, p.help_reasons.join(','), p.consent_given, p.status]

// _format: the same arguments as realApi.js; the mock always makes CSV.
export function exportPensioners(filters = {}, _format = 'xlsx') {
  return respond(() => {
    const user = currentUser()
    // The role is checked first, like the backend.
    requireStaff(user)
    const matching = visibleRecords(user, filters)
    if (matching.length === 0) {
      throw new ApiError(404, 'No records match these filters')
    }
    const file = csvFile([CSV_HEADER, ...matching.map(csvRow)], 'pomogni-export-mock.csv')
    // The file is built first, then the records are marked (as in the backend).
    for (const record of matching) {
      record.status = 'exported'
    }
    return { ...file, count: matching.length }
  }, { copy: false })
}

export function exportDuplicates() {
  return respond(() => {
    const user = currentUser()
    requireStaff(user)
    // Same name and city after normalising case and spaces (a simplified backend rule).
    const key = (p) => `${p.full_name} ${p.city}`.toLowerCase().replace(/\s+/g, ' ').trim()
    const groups = Map.groupBy(pensioners, key)
    const rows = [...groups.values()].filter((group) => group.length > 1).flat().map(csvRow)
    return csvFile([CSV_HEADER, ...rows], 'duplicates-mock.csv')
  }, { copy: false })
}
