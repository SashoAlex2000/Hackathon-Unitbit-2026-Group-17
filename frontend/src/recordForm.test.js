import { describe, expect, it } from 'vitest'
import {
  emptyValues,
  errorsWithoutField,
  firstErrorInputId,
  inputIdFor,
  toFormValues,
  validateRecord,
} from './recordForm.js'

const valid = {
  ...emptyValues(),
  full_name: 'Йордан Колев Минчев',
  address: 'ул. Опълченска 5',
  city: 'Плевен',
  help_reasons: ['shopping'],
}

describe('validateRecord', () => {
  it('accepts a record with the required fields only (phone, schedule and notes are optional)', () => {
    expect(validateRecord(valid)).toEqual({})
  })

  it('asks for the required fields and at least one help reason', () => {
    expect(validateRecord({ ...emptyValues(), full_name: '   ' })).toEqual({
      full_name: 'Enter the full name.',
      address: 'Enter the address.',
      city: 'Enter the city.',
      help_reasons: 'Choose at least one kind of help.',
    })
  })

  it('checks the phone characters, like the backend', () => {
    expect(validateRecord({ ...valid, phone: '+359 (2) 000-0101' })).toEqual({})
    expect(validateRecord({ ...valid, phone: '02 000 01a1' })).toEqual({ phone: 'Use only digits, spaces and + - ( ).' })
  })

  it('checks the length limits', () => {
    expect(validateRecord({ ...valid, city: 'Б'.repeat(101) })).toEqual({ city: 'Use at most 100 characters.' })
  })

  it('needs both times in a schedule row, and the end after the start', () => {
    const schedule = [
      { key: 'a', day: 'mon', start: '', end: '' },
      { key: 'b', day: 'tue', start: '12:00', end: '10:00' },
      { key: 'c', day: 'wed', start: '10:00', end: '10:00' },
      { key: 'd', day: 'thu', start: '10:00', end: '11:00' },
    ]

    expect(validateRecord({ ...valid, schedule })).toEqual({
      'schedule.0.start': 'Enter the start time.',
      'schedule.0.end': 'Enter the end time.',
      'schedule.1.end': 'The end time must be after the start time.',
      'schedule.2.end': 'The end time must be after the start time.',
    })
  })
})

describe('toFormValues', () => {
  it('turns empty backend values into empty text and gives each schedule row its own key', () => {
    const record = {
      ...valid,
      id: 3,
      status: 'new',
      phone: null,
      notes: null,
      consent_given: true,
      schedule: [
        { day: 'mon', start: '10:00', end: '12:00' },
        { day: 'thu', start: '15:00', end: '17:00' },
      ],
    }

    const values = toFormValues(record)

    expect(values).toMatchObject({ phone: '', notes: '', consent_given: true })
    expect(values).not.toHaveProperty('id')
    expect(values.schedule.map(({ day, start, end }) => [day, start, end])).toEqual([
      ['mon', '10:00', '12:00'],
      ['thu', '15:00', '17:00'],
    ])
    expect(new Set(values.schedule.map((row) => row.key)).size).toBe(2)
  })
})

describe('where errors are shown', () => {
  const twoRows = { ...valid, schedule: [{}, {}] }

  it('maps error keys to inputs, a whole-row error to the row end time', () => {
    expect(inputIdFor('full_name')).toBe('record-full-name')
    expect(inputIdFor('help_reasons')).toBe('record-help-company')
    expect(inputIdFor('schedule')).toBe('schedule-add')
    expect(inputIdFor('schedule.1.start')).toBe('schedule-1-start')
    expect(inputIdFor('schedule.1')).toBe('schedule-1-end')
    expect(inputIdFor('created_by')).toBeNull()
  })

  it('finds the first field with an error, top to bottom', () => {
    expect(firstErrorInputId({ notes: 'x', 'schedule.1.end': 'x', city: 'x' }, twoRows)).toBe('record-city')
    expect(firstErrorInputId({ notes: 'x', 'schedule.1.end': 'x' }, twoRows)).toBe('schedule-1-end')
    expect(firstErrorInputId({ _form: 'x' }, twoRows)).toBeNull()
  })

  it('lists the errors that no field can show', () => {
    expect(errorsWithoutField({ city: 'a', created_by: 'b', 'schedule.5': 'c' }, twoRows)).toEqual(['b', 'c'])
  })
})
