// The records list filters, and how they are kept in the address (?city=София&status=new).
// The keys are the backend's query parameter names. An empty value means "no filter".

export const NO_FILTERS = { city: '', help_reason: '', status: '', q: '' }

// URLSearchParams from the address -> { city, help_reason, status, q }. Unknown parameters are ignored.
export function filtersFromParams(params) {
  const filters = { ...NO_FILTERS }
  for (const key of Object.keys(NO_FILTERS)) {
    filters[key] = params.get(key) ?? ''
  }
  return filters
}

// { city: 'София', status: '', q: '  ' } -> [['city', 'София']]: only the filters that are set,
// trimmed, ready for setSearchParams (and so for the address).
export function paramsFromFilters(filters) {
  return Object.entries(filters)
    .map(([key, value]) => [key, String(value ?? '').trim()])
    .filter(([key, value]) => key in NO_FILTERS && value !== '')
}
