import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { jsonResponse, sentRequest, stubFetch } from '../test/fakeFetch.js'
import { ApiError, download, FORM_ERROR_KEY, getToken, onUnauthorized, request, setToken } from './http.js'

let fetchMock

beforeEach(() => {
  fetchMock = stubFetch()
})

afterEach(() => {
  vi.unstubAllGlobals()
  sessionStorage.clear()
  onUnauthorized(null)
})

// Runs `promise`, expects it to fail, and returns the error.
async function errorOf(promise) {
  try {
    await promise
  } catch (error) {
    return error
  }
  throw new Error('expected the request to fail')
}

describe('request', () => {
  it('calls /api + path and returns the JSON body', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ status: 'ok' }))

    const result = await request('/health')

    expect(result).toEqual({ status: 'ok' })
    const [url, options] = sentRequest(fetchMock)
    expect(url).toBe('/api/health')
    expect(options.method).toBe('GET')
  })

  it('sends the token as a Bearer header when logged in', async () => {
    setToken('abc123')
    fetchMock.mockResolvedValue(jsonResponse([]))

    await request('/pensioners')

    expect(sentRequest(fetchMock)[1].headers.Authorization).toBe('Bearer abc123')
  })

  it('sends no Authorization header without a token', async () => {
    fetchMock.mockResolvedValue(jsonResponse([]))

    await request('/pensioners')

    expect(sentRequest(fetchMock)[1].headers).not.toHaveProperty('Authorization')
  })

  it('sends a JSON body with a JSON content type', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ id: 1 }, 201))

    await request('/pensioners', { method: 'POST', json: { full_name: 'Иван' } })

    const [, options] = sentRequest(fetchMock)
    expect(options.method).toBe('POST')
    expect(options.headers['Content-Type']).toBe('application/json')
    expect(JSON.parse(options.body)).toEqual({ full_name: 'Иван' })
  })

  it('builds the query string, leaving out empty filters and encoding Cyrillic', async () => {
    fetchMock.mockResolvedValue(jsonResponse([]))

    await request('/pensioners', { query: { city: 'Пловдив', help_reason: 'shopping', status: '', q: '  ', x: null } })

    const url = new URL(sentRequest(fetchMock)[0], 'http://localhost')
    expect(url.pathname).toBe('/api/pensioners')
    expect(Object.fromEntries(url.searchParams)).toEqual({ city: 'Пловдив', help_reason: 'shopping' })
    expect(sentRequest(fetchMock)[0]).toContain('city=%D0%9F') // "П", percent-encoded
  })

  it('returns null for 204 No Content', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }))

    expect(await request('/pensioners/1', { method: 'DELETE' })).toBeNull()
  })

  it('on 401: clears the token, calls the unauthorized handler, and throws', async () => {
    setToken('expired')
    const handler = vi.fn()
    onUnauthorized(handler)
    fetchMock.mockResolvedValue(jsonResponse({ detail: 'Could not validate credentials' }, 401))

    const error = await errorOf(request('/pensioners'))

    expect(error).toBeInstanceOf(ApiError)
    expect(error.status).toBe(401)
    expect(getToken()).toBeNull()
    expect(handler).toHaveBeenCalledOnce()
  })

  it('on 401 for a request without auth (the login itself): throws, but keeps the session handler out of it', async () => {
    const handler = vi.fn()
    onUnauthorized(handler)
    fetchMock.mockResolvedValue(jsonResponse({ detail: 'Incorrect username or password' }, 401))

    const error = await errorOf(request('/auth/login', { method: 'POST', form: {}, auth: false }))

    expect(error.status).toBe(401)
    expect(error.message).toBe('Incorrect username or password')
    expect(handler).not.toHaveBeenCalled()
  })

  it("on 404: throws an ApiError with the server's message", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ detail: 'Pensioner not found' }, 404))

    const error = await errorOf(request('/pensioners/99'))

    expect(error).toBeInstanceOf(ApiError)
    expect(error.status).toBe(404)
    expect(error.message).toBe('Pensioner not found')
  })

  it('on 422: throws an ApiError with one message per field', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(
        {
          detail: [
            { type: 'missing', loc: ['body', 'full_name'], msg: 'Field required' },
            { type: 'too_short', loc: ['body', 'full_name'], msg: 'A second message for the same field' },
            { type: 'value_error', loc: ['body', 'schedule', 0], msg: 'Value error, start must be before end' },
            { type: 'enum', loc: ['body', 'schedule', 1, 'day'], msg: "Input should be 'mon', 'tue' or 'wed'" },
            { type: 'missing', loc: ['body'], msg: 'Field required' },
          ],
        },
        422,
      ),
    )

    const error = await errorOf(request('/pensioners', { method: 'POST', json: {} }))

    expect(error.status).toBe(422)
    expect(error.fieldErrors).toEqual({
      full_name: 'Field required',
      'schedule.0': 'start must be before end',
      'schedule.1.day': "Input should be 'mon', 'tue' or 'wed'",
      [FORM_ERROR_KEY]: 'Field required',
    })
  })

  it('when the server cannot be reached: throws an ApiError with status 0', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))

    const error = await errorOf(request('/pensioners'))

    expect(error).toBeInstanceOf(ApiError)
    expect(error.status).toBe(0)
  })

  it('when an error answer is not JSON: still throws with the status', async () => {
    fetchMock.mockResolvedValue(new Response('<h1>Bad Gateway</h1>', { status: 502 }))

    const error = await errorOf(request('/pensioners'))

    expect(error.status).toBe(502)
    expect(error.message).toBe('Request failed (502)')
  })
})

describe('download', () => {
  it('returns the file and the name from Content-Disposition', async () => {
    fetchMock.mockResolvedValue(
      new Response('id;full_name', { headers: { 'Content-Disposition': 'attachment; filename="pensioners.csv"' } }),
    )

    const { blob, filename } = await download('/export')

    expect(filename).toBe('pensioners.csv')
    expect(await blob.text()).toBe('id;full_name')
  })

  it('decodes non-Latin file names (filename*=UTF-8)', async () => {
    fetchMock.mockResolvedValue(
      new Response('x', {
        headers: { 'Content-Disposition': "attachment; filename*=UTF-8''%D0%B7%D0%B0%D0%BF%D0%B8%D1%81%D0%B8.csv" },
      }),
    )

    expect((await download('/export')).filename).toBe('записи.csv')
  })
})
