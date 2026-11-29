import { describe, expect, it } from 'vitest'
import { filtersFromParams, NO_FILTERS, paramsFromFilters } from './recordFilters.js'

describe('filtersFromParams', () => {
  it('reads the known filters from the address and ignores anything else', () => {
    const params = new URLSearchParams('city=%D0%A1%D0%BE%D1%84%D0%B8%D1%8F&status=new&page=3')

    expect(filtersFromParams(params)).toEqual({ ...NO_FILTERS, city: 'София', status: 'new' })
  })

  it('gives empty filters for an address without any', () => {
    expect(filtersFromParams(new URLSearchParams())).toEqual(NO_FILTERS)
  })
})

describe('paramsFromFilters', () => {
  it('keeps only the filters that are set, trimmed', () => {
    expect(paramsFromFilters({ city: ' София ', help_reason: '', status: 'new', q: '   ' })).toEqual([
      ['city', 'София'],
      ['status', 'new'],
    ])
  })

  it('leaves out keys that are not filters', () => {
    expect(paramsFromFilters({ q: 'иван', other: 'x' })).toEqual([['q', 'иван']])
  })
})
