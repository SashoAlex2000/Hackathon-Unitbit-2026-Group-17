// The only code that calls the backend over HTTP (fetch), and the only code that
// touches the login token. Components never call fetch themselves: they use the
// functions in realApi.js / mockApi.js, through index.js.

// ---------------------------------------------------------------------------
// Login token
// ---------------------------------------------------------------------------

const TOKEN_KEY = 'pomogni-dnes.token'

// sessionStorage: survives a page refresh, removed when the browser tab is closed.
export function getToken() {
  return sessionStorage.getItem(TOKEN_KEY)
}

export function setToken(token) {
  sessionStorage.setItem(TOKEN_KEY, token)
}

export function clearToken() {
  sessionStorage.removeItem(TOKEN_KEY)
}

// ---------------------------------------------------------------------------
// When the login is no longer valid (401)
// ---------------------------------------------------------------------------

// This module can't change the page itself. The app registers a function here
// (step 3: "go to the login screen"), and it is called on any 401.
let unauthorizedHandler = null

export function onUnauthorized(handler) {
  unauthorizedHandler = handler
}

export function handleUnauthorized() {
  clearToken()
  unauthorizedHandler?.()
}

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

// The key for a 422 error that doesn't belong to one field.
export const FORM_ERROR_KEY = '_form'

export class ApiError extends Error {
  constructor(status, message, fieldErrors = {}) {
    super(message)
    this.name = 'ApiError'
    // The HTTP status code. 0 means the server could not be reached at all.
    this.status = status
    // Only for 422: one message per field, e.g.
    // { full_name: 'Field required', 'schedule.0': 'start must be before end' }
    this.fieldErrors = fieldErrors
  }
}

// Turns FastAPI's 422 `detail` list into one message per field.
// Each item has `loc`, e.g. ['body', 'schedule', 0, 'end']: the first part says where
// the value came from (body / query / path), the rest is the field.
export function fieldErrorsFromDetail(detail) {
  const errors = {}
  if (!Array.isArray(detail)) {
    return errors
  }
  for (const item of detail) {
    const key = (item.loc ?? []).slice(1).join('.') || FORM_ERROR_KEY
    // Keep the first message per field: one clear message is enough to fix it.
    if (!(key in errors)) {
      // Pydantic puts "Value error, " in front of messages from the backend's own checks.
      errors[key] = String(item.msg ?? '').replace(/^Value error, /, '')
    }
  }
  return errors
}

async function errorFromResponse(response) {
  // The body is usually {"detail": ...}, but may be missing or not JSON (e.g. a proxy error page).
  const body = await response.json().catch(() => null)
  const detail = body?.detail
  if (response.status === 422) {
    return new ApiError(422, 'Some fields are not valid', fieldErrorsFromDetail(detail))
  }
  const message = typeof detail === 'string' ? detail : `Request failed (${response.status})`
  return new ApiError(response.status, message)
}

// ---------------------------------------------------------------------------
// Requests
// ---------------------------------------------------------------------------

// { city: 'Пловдив', status: '' } -> '?city=%D0%9F...'. Empty values are left out (= no filter).
function queryString(query = {}) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      params.append(key, value)
    }
  }
  const text = params.toString()
  return text ? `?${text}` : ''
}

// Sends one request and returns the Response, or throws an ApiError.
//   json:  send this object as a JSON body
//   form:  send these fields as an HTML form (what FastAPI's login expects)
//   auth:  false for the login request itself: no token is sent, and a 401 there
//          means "wrong password", not "your session has expired"
async function send(path, { method = 'GET', query, json, form, auth = true } = {}) {
  const headers = {}
  let body

  if (json !== undefined) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(json)
  } else if (form !== undefined) {
    // fetch sets the form content type (application/x-www-form-urlencoded) itself.
    body = new URLSearchParams(form)
  }

  const token = getToken()
  if (auth && token) {
    headers.Authorization = `Bearer ${token}`
  }

  let response
  try {
    response = await fetch(`/api${path}${queryString(query)}`, { method, headers, body })
  } catch {
    // fetch only throws when there is no answer at all (server down, no network).
    throw new ApiError(0, 'The server could not be reached')
  }

  if (response.status === 401 && auth) {
    handleUnauthorized()
  }
  if (!response.ok) {
    throw await errorFromResponse(response)
  }
  return response
}

// For JSON endpoints. Returns the parsed body, or null when there is none (204 No Content).
export async function request(path, options) {
  const response = await send(path, options)
  if (response.status === 204) {
    return null
  }
  return response.json()
}

// For file downloads. Returns { blob, filename, headers }: the file's content, the name the
// server suggests in its Content-Disposition header, and all response headers.
export async function download(path, options) {
  const response = await send(path, options)
  return {
    blob: await response.blob(),
    filename: filenameFrom(response.headers.get('Content-Disposition')),
    headers: response.headers,
  }
}

// 'attachment; filename="records.csv"'                 -> 'records.csv'
// "attachment; filename*=UTF-8''%D0%B7%D0%B0%D0%BF.csv" -> 'зап.csv' (non-Latin names)
function filenameFrom(header) {
  if (!header) {
    return null
  }
  const encoded = /filename\*=UTF-8''([^;]+)/i.exec(header)
  if (encoded) {
    return decodeURIComponent(encoded[1])
  }
  const plain = /filename="?([^";]+)"?/i.exec(header)
  return plain ? plain[1] : null
}
