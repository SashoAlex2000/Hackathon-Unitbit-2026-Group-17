import { describe, expect, it } from 'vitest'
import { cityOptions, formatDate, formatHelpReasons } from './format.js'

describe('formatDate', () => {
  it('writes a backend date (UTC) as day, short month and year', () => {
    // Midday UTC, so the date is the same in every time zone the tests might run in.
    expect(formatDate('2026-11-27T12:00:00Z')).toBe('27 Nov 2026')
    expect(formatDate('2026-11-27T12:00:00.790692Z')).toBe('27 Nov 2026')
  })
})

describe('formatHelpReasons', () => {
  it('writes the reasons as words, in the given order', () => {
    expect(formatHelpReasons(['prepared_food', 'company'])).toBe('Prepared food, Company')
  })
})

describe('cityOptions', () => {
  const recordsIn = (...cities) => cities.map((city) => ({ city }))

  it('lists each city once, ignoring upper/lower case and extra spaces', () => {
    expect(cityOptions(recordsIn('София', 'софия', ' София ', 'Варна'))).toEqual(['Варна', 'София'])
  })

  it('shows the most common spelling', () => {
    expect(cityOptions(recordsIn('софия', 'София', 'София'))).toEqual(['София'])
  })

  it('sorts in Bulgarian alphabetical order', () => {
    expect(cityOptions(recordsIn('Русе', 'Бургас', 'Стара Загора', 'Плевен', 'Пловдив'))).toEqual([
      'Бургас',
      'Плевен',
      'Пловдив',
      'Русе',
      'Стара Загора',
    ])
  })

  it('skips empty cities and copes with no records', () => {
    expect(cityOptions(recordsIn('  ', 'Варна'))).toEqual(['Варна'])
    expect(cityOptions([])).toEqual([])
  })
})
