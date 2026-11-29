// The real backend API. Every function here has a twin with the same name and
// arguments in mockApi.js, so screens work the same with either.
// Endpoints: http://localhost:8000/docs (the source of truth).

import { clearToken, download, getToken, request, setToken } from './http.js'
import { toPensionerInput } from './pensionerInput.js'

// ---- Login ----------------------------------------------------------------

// Throws ApiError 401 on a wrong username or password. On success the token is stored,
// and every later request sends it.
export async function login(username, password) {
  // Form fields, not JSON: that is what FastAPI's OAuth2 password login expects.
  const data = await request('/auth/login', { method: 'POST', form: { username, password }, auth: false })
  setToken(data.access_token)
}

export function logout() {
  clearToken()
}

export function isLoggedIn() {
  return getToken() !== null
}

// -> { id, username, full_name, role: 'volunteer' | 'staff' }
export function getCurrentUser() {
  return request('/auth/me')
}

// ---- Pensioner records -----------------------------------------------------

// filters: { city, help_reason, status, q } (all optional; q = part of the name).
// Volunteers get only their own records: the backend filters them.
export function listPensioners(filters = {}) {
  return request('/pensioners', { query: filters })
}

export function getPensioner(id) {
  return request(`/pensioners/${id}`)
}

export function createPensioner(record) {
  return request('/pensioners', { method: 'POST', json: toPensionerInput(record) })
}

export function updatePensioner(id, record) {
  return request(`/pensioners/${id}`, { method: 'PUT', json: toPensionerInput(record) })
}

// Staff only. Resolves to null (204 No Content).
export function deletePensioner(id) {
  return request(`/pensioners/${id}`, { method: 'DELETE' })
}

// ---- Export (staff only) ---------------------------------------------------

// Downloads ALL records matching the filters (the same filters as listPensioners), also those
// without consent, and the backend marks them as exported. POST, because it changes data.
//   format: 'xlsx' (for people, the default) or 'csv' (for other systems)
// -> { blob, filename, count }. 404 when no records match, 403 for volunteers.
export async function exportPensioners(filters = {}, format = 'xlsx') {
  const { blob, filename, headers } = await download('/export', { method: 'POST', query: { ...filters, format } })
  return { blob, filename, count: Number(headers.get('X-Export-Count')) }
}

// -> { blob, filename }: groups of possible duplicate records, for a person to resolve.
// Draft contract only: the backend has no duplicates report yet, and no screen uses this.
export function exportDuplicates() {
  return download('/export/duplicates')
}
