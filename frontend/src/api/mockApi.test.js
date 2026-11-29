import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { onUnauthorized } from './http.js'
import * as mockApi from './mockApi.js'
import { MOCK_PASSWORD } from './mockData.js'
import * as realApi from './realApi.js'

beforeEach(() => {
  mockApi.resetMockData()
})

afterEach(() => {
  sessionStorage.clear()
  onUnauthorized(null)
})

const loginAs = (username) => mockApi.login(username, MOCK_PASSWORD)

const validRecord = {
  full_name: 'Йордан Колев Минчев',
  address: 'ул. Опълченска 5',
  city: 'Плевен',
  phone: '064 000 123',
  help_reasons: ['shopping'],
  schedule: [{ day: 'tue', start: '09:00', end: '10:00' }],
  notes: '',
  // Volunteers may not record consent (only staff), so the shared example has none.
  consent_given: false,
}

it('has every function of the real API, with the same number of arguments', () => {
  for (const [name, realFunction] of Object.entries(realApi)) {
    expect(typeof mockApi[name], name).toBe('function')
    expect(mockApi[name].length, name).toBe(realFunction.length)
  }
})

describe('login', () => {
  it('logs in a seeded user and returns their role from getCurrentUser', async () => {
    await loginAs('volunteer1')

    expect(mockApi.isLoggedIn()).toBe(true)
    expect(await mockApi.getCurrentUser()).toEqual({
      id: 2,
      username: 'volunteer1',
      full_name: 'Борис Ангелов',
      role: 'volunteer',
    })
  })

  it('rejects a wrong password with 401', async () => {
    await expect(mockApi.login('volunteer1', 'wrong')).rejects.toMatchObject({ status: 401 })
    expect(mockApi.isLoggedIn()).toBe(false)
  })

  it('without a login, calls fail with 401 and the unauthorized handler runs', async () => {
    const handler = vi.fn()
    onUnauthorized(handler)

    await expect(mockApi.listPensioners()).rejects.toMatchObject({ status: 401 })
    expect(handler).toHaveBeenCalledOnce()
  })

  it('logout ends the session', async () => {
    await loginAs('staff')

    mockApi.logout()

    expect(mockApi.isLoggedIn()).toBe(false)
    await expect(mockApi.getCurrentUser()).rejects.toMatchObject({ status: 401 })
  })
})

describe('who sees what', () => {
  it('staff see all records, newest first', async () => {
    await loginAs('staff')

    const records = await mockApi.listPensioners()

    expect(records).toHaveLength(10)
    const dates = records.map((r) => r.created_at)
    expect(dates).toEqual([...dates].sort().reverse())
  })

  it('a volunteer sees only their own records', async () => {
    await loginAs('volunteer1')

    const records = await mockApi.listPensioners()

    expect(records.length).toBeGreaterThan(0)
    expect(records.every((r) => r.created_by.username === 'volunteer1')).toBe(true)
  })

  it("a volunteer gets 404 (not 403) for another volunteer's record", async () => {
    await loginAs('volunteer1')

    // Record 3 belongs to volunteer2.
    await expect(mockApi.getPensioner(3)).rejects.toMatchObject({ status: 404 })
    await expect(mockApi.updatePensioner(3, validRecord)).rejects.toMatchObject({ status: 404 })
  })
})

describe('filters', () => {
  beforeEach(() => loginAs('staff'))

  it('by city, ignoring upper/lower case', async () => {
    const records = await mockApi.listPensioners({ city: 'СОФИЯ' })

    expect(records.length).toBeGreaterThan(0)
    expect(records.every((r) => r.city.toLowerCase() === 'софия')).toBe(true)
  })

  it('by help reason (records that include it)', async () => {
    const records = await mockApi.listPensioners({ help_reason: 'prepared_food' })

    expect(records.length).toBeGreaterThan(0)
    expect(records.every((r) => r.help_reasons.includes('prepared_food'))).toBe(true)
  })

  it('by status', async () => {
    const records = await mockApi.listPensioners({ status: 'exported' })

    expect(records.length).toBeGreaterThan(0)
    expect(records.every((r) => r.status === 'exported')).toBe(true)
  })

  it('by part of the name, and empty filters mean "no filter"', async () => {
    const records = await mockApi.listPensioners({ q: 'петров', city: '', status: '' })

    expect(records.map((r) => r.id).sort()).toEqual([1, 7])
  })
})

describe('changing records', () => {
  it('creates a record as "new", with the logged-in user as creator', async () => {
    await loginAs('volunteer2')

    const created = await mockApi.createPensioner(validRecord)

    expect(created).toMatchObject({ full_name: 'Йордан Колев Минчев', status: 'new', notes: null })
    expect(created.created_by.username).toBe('volunteer2')
    expect(await mockApi.getPensioner(created.id)).toEqual(created)
  })

  it('rejects invalid input with 422 field errors, like the backend', async () => {
    await loginAs('volunteer1')
    const invalid = {
      ...validRecord,
      full_name: '   ',
      help_reasons: [],
      schedule: [{ day: 'mon', start: '12:00', end: '10:00' }],
    }

    await expect(mockApi.createPensioner(invalid)).rejects.toMatchObject({
      status: 422,
      fieldErrors: {
        full_name: 'String should have at least 1 character',
        help_reasons: 'List should have at least 1 item after validation, not 0',
        'schedule.0': 'start must be before end',
      },
    })
  })

  it('rejects a phone number with letters, and overlapping time slots, with 422', async () => {
    await loginAs('staff')
    const invalid = {
      ...validRecord,
      phone: '02 abc',
      schedule: [
        { day: 'mon', start: '10:00', end: '12:00' },
        { day: 'mon', start: '11:00', end: '13:00' },
      ],
    }

    await expect(mockApi.createPensioner(invalid)).rejects.toMatchObject({
      status: 422,
      fieldErrors: {
        phone: String.raw`String should match pattern '^[0-9+()\- ]+$'`,
        schedule: 'overlapping slots on mon: 10:00-12:00 and 11:00-13:00',
      },
    })
  })

  it('updates a record and records who changed it', async () => {
    await loginAs('staff')
    const record = await mockApi.getPensioner(1)

    const updated = await mockApi.updatePensioner(1, { ...record, city: 'Перник' })

    expect(updated.city).toBe('Перник')
    expect(updated.updated_by.username).toBe('staff')
    expect(updated.created_by.username).toBe('volunteer1')
  })

  it('does not let a screen change stored data by editing a returned object', async () => {
    await loginAs('staff')
    const record = await mockApi.getPensioner(1)

    record.full_name = 'changed by accident'

    expect((await mockApi.getPensioner(1)).full_name).toBe('Иван Петров Георгиев')
  })

  it('only staff can delete: volunteers get 403', async () => {
    await loginAs('volunteer1')
    await expect(mockApi.deletePensioner(1)).rejects.toMatchObject({ status: 403 })

    mockApi.logout()
    await loginAs('staff')
    expect(await mockApi.deletePensioner(1)).toBeNull()
    await expect(mockApi.getPensioner(1)).rejects.toMatchObject({ status: 404 })
  })
})

describe('consent (only staff may record it)', () => {
  it('a volunteer creating a record with consent gets 403', async () => {
    await loginAs('volunteer1')

    await expect(mockApi.createPensioner({ ...validRecord, consent_given: true })).rejects.toMatchObject({
      status: 403,
      message: 'Only staff can change consent',
    })
  })

  it('a volunteer can save their record when consent stays as it was', async () => {
    await loginAs('volunteer1')
    const record = await mockApi.getPensioner(1) // consent given

    const updated = await mockApi.updatePensioner(1, { ...record, notes: 'Обади се днес.' })

    expect(updated).toMatchObject({ consent_given: true, notes: 'Обади се днес.' })
  })

  it('a volunteer changing consent on an existing record gets 403', async () => {
    await loginAs('volunteer1')
    const record = await mockApi.getPensioner(1)

    await expect(mockApi.updatePensioner(1, { ...record, consent_given: false })).rejects.toMatchObject({ status: 403 })
  })

  it('staff can record consent', async () => {
    await loginAs('staff')
    const record = await mockApi.getPensioner(4) // no consent yet

    expect(await mockApi.updatePensioner(4, { ...record, consent_given: true })).toMatchObject({ consent_given: true })
  })
})

describe('export', () => {
  it('is for staff only', async () => {
    await loginAs('volunteer1')

    await expect(mockApi.exportPensioners()).rejects.toMatchObject({ status: 403 })
    await expect(mockApi.exportDuplicates()).rejects.toMatchObject({ status: 403 })
  })

  it('returns a CSV of the filtered records that Excel reads as UTF-8, with the count', async () => {
    await loginAs('staff')

    const { blob, filename, count } = await mockApi.exportPensioners({ city: 'Пловдив' }, 'csv')

    expect(filename).toBe('pomogni-export-mock.csv')
    expect(count).toBe(1)
    const bytes = new Uint8Array(await blob.arrayBuffer())
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]) // the UTF-8 BOM
    const lines = new TextDecoder().decode(bytes.slice(3)).split('\r\n')
    expect(lines).toHaveLength(2) // header + the one Plovdiv record
    expect(lines[1]).toContain('"Пловдив"')
  })

  it('exports records without consent too, and marks the exported records as "exported"', async () => {
    await loginAs('staff')

    // Record 4 (София) has no consent and status "new".
    const { count } = await mockApi.exportPensioners({ city: 'софия' })

    expect(count).toBe(3)
    expect((await mockApi.getPensioner(4)).status).toBe('exported')
    expect((await mockApi.getPensioner(3)).status).toBe('new') // Варна: not exported
  })

  it('answers 404 when no records match, and marks nothing', async () => {
    await loginAs('staff')

    await expect(mockApi.exportPensioners({ q: 'Несъществуващ' })).rejects.toMatchObject({
      status: 404,
      message: 'No records match these filters',
    })
    expect(await mockApi.listPensioners({ status: 'exported' })).toHaveLength(2)
  })

  it('the duplicates file lists the records that share a name and city', async () => {
    await loginAs('staff')

    const { blob } = await mockApi.exportDuplicates()

    const lines = (await blob.text()).replace('\uFEFF', '').split('\r\n')
    expect(lines.slice(1).map((line) => line.split(';')[0])).toEqual(['"1"', '"7"'])
  })
})
