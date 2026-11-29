import { Box, Button, FormHelperText, Stack, TextField, Typography } from '@mui/material'
import { labels } from '../labels.js'
import { DAYS, newScheduleRow } from '../recordForm.js'
import { useFocusAfterRender } from '../useFocusAfterRender.js'

const text = labels.form

// The weekly time slots: rows of day + from + to, with Add and Remove buttons.
//   rows:     [{ key, day, start, end }]
//   errors:   the form's errors ('schedule' for the whole list, 'schedule.0.end' for a field, ...)
//   onChange: called with the new list of rows
export default function ScheduleEditor({ rows, errors, onChange }) {
  // After adding or removing a row, the keyboard focus is moved (once the change is drawn).
  const focusLater = useFocusAfterRender()

  function update(index, field, value) {
    onChange(rows.map((row, i) => (i === index ? { ...row, [field]: value } : row)))
  }

  function add() {
    // Focus the new row's first field, so keyboard users can carry on typing.
    focusLater(`schedule-${rows.length}-day`)
    onChange([...rows, newScheduleRow()])
  }

  function remove(index) {
    // The Remove button disappears with its row; move the focus to "Add time slot" instead.
    focusLater('schedule-add')
    onChange(rows.filter((_, i) => i !== index))
  }

  const listError = errors.schedule

  return (
    <Box component="fieldset" aria-describedby="schedule-hint" sx={{ border: 1, borderColor: 'divider', borderRadius: 1, p: 2, m: 0 }}>
      <Typography component="legend" sx={{ px: 1, fontWeight: 600 }}>
        {text.schedule}
      </Typography>
      <FormHelperText id="schedule-hint" sx={{ mt: 0, mb: 2 }}>
        {text.scheduleHint}
      </FormHelperText>
      {/* Errors for the list as a whole, e.g. two overlapping slots (checked by the backend). */}
      {listError && (
        <FormHelperText error id="schedule-error" sx={{ mb: 2, fontSize: '1rem' }}>
          {listError}
        </FormHelperText>
      )}

      <Stack spacing={2}>
        {rows.map((row, i) => {
          const id = (field) => `schedule-${i}-${field}`
          const errorFor = (field) => errors[`schedule.${i}.${field}`]
          // A whole-row error ("start must be before end" from the backend) is shown at the end time.
          const endError = errorFor('end') ?? errors[`schedule.${i}`]
          return (
            // role="group" + a name: screen readers say "Time slot 2" before "Day", "From", "To".
            <Stack
              key={row.key}
              role="group"
              aria-label={text.slot(i + 1)}
              direction="row"
              useFlexGap
              sx={{ flexWrap: 'wrap', gap: 2, alignItems: 'flex-start' }}
            >
              <TextField
                id={id('day')}
                select
                label={text.day}
                value={row.day}
                onChange={(event) => update(i, 'day', event.target.value)}
                error={Boolean(errorFor('day'))}
                helperText={errorFor('day')}
                slotProps={{ select: { native: true }, inputLabel: { shrink: true } }}
                sx={{ minWidth: 170 }}
              >
                {DAYS.map((day) => (
                  <option key={day} value={day}>
                    {labels.days[day]}
                  </option>
                ))}
              </TextField>
              <TextField
                id={id('start')}
                type="time"
                label={text.from}
                value={row.start}
                onChange={(event) => update(i, 'start', event.target.value)}
                error={Boolean(errorFor('start'))}
                helperText={errorFor('start')}
                slotProps={{ inputLabel: { shrink: true } }}
                sx={{ width: 150 }}
              />
              <TextField
                id={id('end')}
                type="time"
                label={text.to}
                value={row.end}
                onChange={(event) => update(i, 'end', event.target.value)}
                error={Boolean(endError)}
                helperText={endError}
                slotProps={{ inputLabel: { shrink: true } }}
                sx={{ width: 150 }}
              />
              <Button
                variant="outlined"
                color="error"
                onClick={() => remove(i)}
                aria-label={text.removeSlotLabel(i + 1)}
                sx={{ mt: 1 }}
              >
                {text.removeSlot}
              </Button>
            </Stack>
          )
        })}
      </Stack>

      <Button
        id="schedule-add"
        variant="outlined"
        onClick={add}
        aria-describedby={listError ? 'schedule-error' : undefined}
        sx={{ mt: rows.length > 0 ? 2 : 0 }}
      >
        {text.addSlot}
      </Button>
    </Box>
  )
}
