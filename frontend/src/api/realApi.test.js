import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { jsonResponse, sentRequest, stubFetch } from '../test/fakeFetch.js'
import { getToken, setToken } from './http.js'
import { api } from './index.js'
import * as realApi from './realApi.js'

let fetchMock

beforeEach(() => {
  fetchMock = stubFetch()
})

afterEach(() => {
  vi.unstubAllGlobals()
  sessionStorage.clear()
})

// A record as the backend returns it: it has fields the backend does NOT accept back.
const storedRecord = {
  id: 7,
  full_name: 'Иван Петров Георгиев',
  address: 'ул. Шипка 12',
  city: 'София',
  phone: '02 000 0101',
  help_reasons: ['company'],
  schedule: [{ day: 'mon', start: '10:00', end: '12:00' }],
  notes: null,
  consent_given: true,
  status: 'new',
  created_by: { id: 2, username: 'volunteer1', full_name: 'Борис Ангелов' },
  updated_by: { id: 2, username: 'volunteer1', full_name: 'Борис Ангелов' },
  created_at: '2026-11-01T10:00:00Z',
  updated_at: '2026-11-01T10:00:00Z',
}

const acceptedFields = ['full_name', 'address', 'city', 'phone', 'help_reasons', 'schedule', 'notes', 'consent_given']

it('is the API the app uses outside mock mode', () => {
  expect(api).toBe(realApi)
})

describe('login', () => {
  it('sends the user name and password as form fields and stores the token', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ access_token: 'tok-1', token_type: 'bearer' }))

    await realApi.login('volunteer1', 'secret')

    const [url, options] = sentRequest(fetchMock)
    expect(url).toBe('/api/auth/login')
    expect(options.method).toBe('POST')
    expect(options.body).toBeInstanceOf(URLSearchParams)
    expect(options.body.get('username')).toBe('volunteer1')
    expect(options.body.get('password')).toBe('secret')
    expect(getToken()).toBe('tok-1')
    expect(realApi.isLoggedIn()).toBe(true)
  })

  it('stores nothing when the login is wrong', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ detail: 'Incorrect username or password' }, 401))

    await expect(realApi.login('volunteer1', 'wrong')).rejects.toMatchObject({ status: 401 })
    expect(realApi.isLoggedIn()).toBe(false)
  })

  it('logout forgets the token', () => {
    setToken('tok-1')

    realApi.logout()

    expect(realApi.isLoggedIn()).toBe(false)
  })

  it('getCurrentUser asks GET /api/auth/me', async () => {
    const me = { id: 1, username: 'staff', full_name: 'Елица Маринова', role: 'staff' }
    fetchMock.mockResolvedValue(jsonResponse(me))

    expect(await realApi.getCurrentUser()).toEqual(me)
    expect(sentRequest(fetchMock)[0]).toBe('/api/auth/me')
  })
})

describe('pensioner records', () => {
  it('listPensioners sends the filters as query parameters', async () => {
    fetchMock.mockResolvedValue(jsonResponse([storedRecord]))

    const records = await realApi.listPensioners({ city: 'София', status: 'new' })

    expect(records).toEqual([storedRecord])
    const url = new URL(sentRequest(fetchMock)[0], 'http://localhost')
    expect(url.pathname).toBe('/api/pensioners')
    expect(Object.fromEntries(url.searchParams)).toEqual({ city: 'София', status: 'new' })
  })

  it('getPensioner asks GET /api/pensioners/{id}', async () => {
    fetchMock.mockResolvedValue(jsonResponse(storedRecord))

    await realApi.getPensioner(7)

    expect(sentRequest(fetchMock)[0]).toBe('/api/pensioners/7')
  })

  it('createPensioner POSTs only the fields the backend accepts', async () => {
    fetchMock.mockResolvedValue(jsonResponse(storedRecord, 201))

    const created = await realApi.createPensioner({ ...storedRecord, id: undefined })

    expect(created).toEqual(storedRecord)
    const [url, options] = sentRequest(fetchMock)
    expect(url).toBe('/api/pensioners')
    expect(options.method).toBe('POST')
    expect(Object.keys(JSON.parse(options.body)).sort()).toEqual([...acceptedFields].sort())
  })

  it('updatePensioner PUTs only the accepted fields, even when given a full stored record', async () => {
    fetchMock.mockResolvedValue(jsonResponse(storedRecord))
    const withExtraSlotField = { ...storedRecord, schedule: [{ day: 'mon', start: '10:00', end: '12:00', id: 'row-1' }] }

    await realApi.updatePensioner(7, withExtraSlotField)

    const [url, options] = sentRequest(fetchMock)
    expect(url).toBe('/api/pensioners/7')
    expect(options.method).toBe('PUT')
    const body = JSON.parse(options.body)
    expect(Object.keys(body).sort()).toEqual([...acceptedFields].sort())
    expect(body.schedule).toEqual([{ day: 'mon', start: '10:00', end: '12:00' }])
  })

  it('sends consent as false unless it was explicitly given', async () => {
    fetchMock.mockResolvedValue(jsonResponse(storedRecord, 201))

    await realApi.createPensioner({ full_name: 'Иван' })

    expect(JSON.parse(sentRequest(fetchMock)[1].body).consent_given).toBe(false)
  })

  it('deletePensioner sends DELETE and resolves to null', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }))

    expect(await realApi.deletePensioner(7)).toBeNull()
    const [url, options] = sentRequest(fetchMock)
    expect(url).toBe('/api/pensioners/7')
    expect(options.method).toBe('DELETE')
  })
})

describe('export', () => {
  it('exportPensioners POSTs the filters and the format, and returns the file and the count', async () => {
    fetchMock.mockResolvedValue(
      new Response('data', {
        headers: {
          'Content-Disposition': 'attachment; filename="pomogni-export-2026-11-29-0740-UTC.csv"',
          'X-Export-Count': '12',
        },
      }),
    )

    const file = await realApi.exportPensioners({ help_reason: 'company', status: '' }, 'csv')

    const [url, options] = sentRequest(fetchMock)
    expect(options.method).toBe('POST')
    expect(url).toBe('/api/export?help_reason=company&format=csv')
    expect(file.filename).toBe('pomogni-export-2026-11-29-0740-UTC.csv')
    expect(file.count).toBe(12)
    expect(await file.blob.text()).toBe('data')
  })

  it('exportPensioners asks for Excel (.xlsx) unless told otherwise', async () => {
    fetchMock.mockResolvedValue(new Response('data', { headers: { 'X-Export-Count': '1' } }))

    await realApi.exportPensioners()

    expect(sentRequest(fetchMock)[0]).toBe('/api/export?format=xlsx')
  })

  it('exportPensioners passes on "no records match" (404)', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ detail: 'No records match these filters' }, 404))

    await expect(realApi.exportPensioners({ q: 'няма' })).rejects.toMatchObject({ status: 404 })
  })

  it('exportDuplicates downloads /api/export/duplicates', async () => {
    fetchMock.mockResolvedValue(new Response('data'))

    await realApi.exportDuplicates()

    expect(sentRequest(fetchMock)[0]).toBe('/api/export/duplicates')
  })
})
