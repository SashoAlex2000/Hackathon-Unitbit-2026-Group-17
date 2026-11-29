import { Box, Button, Stack, TextField } from '@mui/material'
import { useState } from 'react'
import { labels } from '../labels.js'
import { NO_FILTERS } from '../recordFilters.js'

// The filter form above the records table (and on the Export page). The filters apply only on
// Search (or Enter), so the list doesn't change under a screen reader user while they are still choosing.
//   initial:     the filters currently applied (from the address)
//   cities:      the cities to offer in the dropdown
//   onSearch:    called with the chosen filters on submit
//   submitLabel: the submit button's text (default "Search")
//   formLabel:   the form's name for screen readers; isSearch: whether it is a search landmark
//   children:    extra fields, shown before the buttons (the Export page's file format)
export default function RecordFilters({
  initial,
  cities,
  onSearch,
  onClear,
  submitLabel = labels.records.search,
  formLabel = labels.records.filtersLabel,
  isSearch = true,
  children,
}) {
  // What the user has chosen so far, before pressing Search.
  const [draft, setDraft] = useState(initial)

  // When the applied filters change from outside (e.g. the Back button), show them in the form.
  // This updates the fields in place instead of rebuilding the form, so the keyboard focus stays
  // on the button the user pressed. (React's pattern for "reset state when a prop changes".)
  const initialKey = JSON.stringify(initial)
  const [shownKey, setShownKey] = useState(initialKey)
  if (initialKey !== shownKey) {
    setShownKey(initialKey)
    setDraft(initial)
  }

  // An address typed by hand may hold a city that isn't in the list: offer it too.
  const cityChoices = draft.city && !cities.includes(draft.city) ? [draft.city, ...cities] : cities

  function change(field) {
    return (event) => setDraft({ ...draft, [field]: event.target.value })
  }

  function handleSubmit(event) {
    event.preventDefault()
    onSearch(draft)
  }

  function handleClear() {
    setDraft(NO_FILTERS)
    onClear()
  }

  return (
    // role="search" marks this as a search area (a landmark screen reader users can jump to).
    <Box component="form" role={isSearch ? 'search' : undefined} aria-label={formLabel} onSubmit={handleSubmit} sx={{ mb: 3 }}>
      <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', gap: 2, alignItems: 'flex-start' }}>
        <FilterSelect id="filter-city" label={labels.records.city} value={draft.city} onChange={change('city')}>
          <option value="">{labels.records.allCities}</option>
          {cityChoices.map((city) => (
            <option key={city} value={city} lang="bg">
              {city}
            </option>
          ))}
        </FilterSelect>

        <FilterSelect
          id="filter-help-reason"
          label={labels.records.helpReason}
          value={draft.help_reason}
          onChange={change('help_reason')}
        >
          <option value="">{labels.records.anyHelpReason}</option>
          {Object.entries(labels.helpReasons).map(([value, text]) => (
            <option key={value} value={value}>
              {text}
            </option>
          ))}
        </FilterSelect>

        <FilterSelect id="filter-status" label={labels.records.status} value={draft.status} onChange={change('status')}>
          <option value="">{labels.records.anyStatus}</option>
          {Object.entries(labels.statuses).map(([value, text]) => (
            <option key={value} value={value}>
              {text}
            </option>
          ))}
        </FilterSelect>

        <TextField
          id="filter-name"
          label={labels.records.name}
          type="search"
          value={draft.q}
          onChange={change('q')}
          slotProps={{ htmlInput: { lang: 'bg' } }}
          sx={{ minWidth: 220 }}
        />

        {children}

        <Stack direction="row" spacing={1} sx={{ alignSelf: 'center' }}>
          <Button type="submit" variant="contained" size="large">
            {submitLabel}
          </Button>
          <Button type="button" variant="outlined" size="large" onClick={handleClear}>
            {labels.records.clear}
          </Button>
        </Stack>
      </Stack>
    </Box>
  )
}

// A dropdown that uses the browser's own <select> (native: true). Screen readers and
// keyboards handle it best. shrink keeps the label above the field, since a select always
// shows a value.
function FilterSelect({ id, label, value, onChange, children }) {
  return (
    <TextField
      id={id}
      select
      label={label}
      value={value}
      onChange={onChange}
      slotProps={{ select: { native: true }, inputLabel: { shrink: true } }}
      sx={{ minWidth: 200 }}
    >
      {children}
    </TextField>
  )
}
