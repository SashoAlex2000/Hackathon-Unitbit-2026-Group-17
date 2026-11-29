import { screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api, ApiError } from '../api/index.js'
import * as mockApi from '../api/mockApi.js'
import { renderApp } from '../test/renderApp.jsx'

// Use the in-memory mock instead of the real backend (data: src/api/mockData.js).
vi.mock('../api/index.js', async (importOriginal) => ({
  ...(await importOriginal()),
  api: { ...(await import('../api/mockApi.js')) },
}))

beforeEach(() => {
  mockApi.resetMockData()
})

afterEach(() => {
  vi.restoreAllMocks()
})

// A form field by its label. Required fields have " *" after the label, hence "starts with".
const field = (label) => screen.getByLabelText(new RegExp(`^${label}`))
const slot = (n) => screen.getByRole('group', { name: `Time slot ${n}` })
const slots = () => screen.queryAllByRole('group', { name: /^Time slot/ })
const rowNames = () => screen.getAllByRole('rowheader').map((cell) => cell.textContent)

async function openNewForm(username) {
  const ui = await renderApp('/records/new', { loggedInAs: username })
  await screen.findByRole('heading', { level: 1, name: 'New record' })
  return ui
}

async function fillRequired(ui) {
  await ui.type(field('Full name'), 'Йордан Колев Минчев')
  await ui.type(field('Address'), 'ул. Опълченска 5')
  await ui.type(field('City'), 'Плевен')
  await ui.click(screen.getByRole('checkbox', { name: 'Shopping' }))
}

async function addSlot(ui, n, { day, from, to }) {
  await ui.click(screen.getByRole('button', { name: 'Add time slot' }))
  const row = within(slot(n))
  if (day) {
    await ui.selectOptions(row.getByLabelText('Day'), day)
  }
  await ui.type(row.getByLabelText('From'), from)
  await ui.type(row.getByLabelText('To'), to)
}

const save = (ui) => ui.click(screen.getByRole('button', { name: 'Save' }))

describe('new record', () => {
  it('saves all fields and returns to the list with "Record saved."', async () => {
    const ui = await openNewForm('staff')

    await fillRequired(ui)
    await ui.type(field('Phone'), '064 000 123')
    await addSlot(ui, 1, { day: 'Tuesday', from: '09:00', to: '10:30' })
    await ui.type(field('Notes'), 'Вижда слабо.')
    await ui.click(screen.getByRole('checkbox', { name: 'Consent given' }))
    await save(ui)

    expect(await screen.findByText('Record saved.')).toBeInTheDocument()
    await screen.findByText('11 records')
    expect(rowNames()[0]).toBe('Йордан Колев Минчев')
    expect(await mockApi.getPensioner(11)).toMatchObject({
      full_name: 'Йордан Колев Минчев',
      city: 'Плевен',
      phone: '064 000 123',
      help_reasons: ['shopping'],
      schedule: [{ day: 'tue', start: '09:00', end: '10:30' }],
      notes: 'Вижда слабо.',
      consent_given: true,
      status: 'new',
    })
  })

  it('on an empty Save: explains, marks the fields, focuses the first one, and sends nothing', async () => {
    const create = vi.spyOn(api, 'createPensioner')
    const ui = await openNewForm('staff')

    await save(ui)

    expect(screen.getByRole('alert')).toHaveTextContent('Some fields need correcting.')
    const name = field('Full name')
    expect(name).toHaveAttribute('aria-invalid', 'true')
    expect(name).toHaveAccessibleDescription('Enter the full name.')
    expect(name).toHaveFocus()
    expect(field('City')).toHaveAccessibleDescription('Enter the city.')
    expect(screen.getByRole('group', { name: /^Help needed/ })).toHaveAccessibleDescription(
      'Choose at least one kind of help.',
    )
    expect(create).not.toHaveBeenCalled()
  })

  it('removes a message as soon as its field is being fixed', async () => {
    const ui = await openNewForm('staff')
    await save(ui)

    await ui.type(field('Full name'), 'И')

    expect(field('Full name')).not.toHaveAttribute('aria-invalid', 'true')
    expect(field('Address')).toHaveAttribute('aria-invalid', 'true')
  })

  it('adds and removes time slots, moving the focus sensibly', async () => {
    const ui = await openNewForm('staff')

    await ui.click(screen.getByRole('button', { name: 'Add time slot' }))
    expect(within(slot(1)).getByLabelText('Day')).toHaveFocus()
    await ui.click(screen.getByRole('button', { name: 'Add time slot' }))
    expect(slots()).toHaveLength(2)

    await ui.click(screen.getByRole('button', { name: 'Remove time slot 1' }))

    expect(slots()).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Add time slot' })).toHaveFocus()
  })

  it('checks that a time slot ends after it starts', async () => {
    const ui = await openNewForm('staff')
    await fillRequired(ui)
    await addSlot(ui, 1, { from: '12:00', to: '10:00' })

    await save(ui)

    const to = within(slot(1)).getByLabelText('To')
    expect(to).toHaveAccessibleDescription('The end time must be after the start time.')
    expect(to).toHaveFocus()
  })

  it("shows the backend's 422 errors next to the fields (overlapping slots are checked there)", async () => {
    const ui = await openNewForm('staff')
    await fillRequired(ui)
    await addSlot(ui, 1, { day: 'Monday', from: '10:00', to: '12:00' })
    await addSlot(ui, 2, { day: 'Monday', from: '11:00', to: '13:00' })

    await save(ui)

    const addButton = await screen.findByRole('button', { name: 'Add time slot' })
    expect(addButton).toHaveAccessibleDescription('overlapping slots on mon: 10:00-12:00 and 11:00-13:00')
    expect(addButton).toHaveFocus()
    expect(screen.getByRole('heading', { level: 1, name: 'New record' })).toBeInTheDocument()
  })

  it('puts a backend error for a field under that field', async () => {
    vi.spyOn(api, 'createPensioner').mockRejectedValueOnce(
      new ApiError(422, 'Some fields are not valid', { address: 'String should have at least 1 character' }),
    )
    const ui = await openNewForm('staff')
    await fillRequired(ui)

    await save(ui)

    expect(field('Address')).toHaveAccessibleDescription('String should have at least 1 character')
    expect(field('Address')).toHaveFocus()
  })

  it('lists backend errors that belong to no field at the top', async () => {
    vi.spyOn(api, 'createPensioner').mockRejectedValueOnce(
      new ApiError(422, 'Some fields are not valid', { created_by: 'Extra inputs are not permitted' }),
    )
    const ui = await openNewForm('staff')
    await fillRequired(ui)

    await save(ui)

    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent('Extra inputs are not permitted')
    expect(alert).toHaveFocus()
  })

  it('shows a refusal (403) at the top of the form', async () => {
    vi.spyOn(api, 'createPensioner').mockRejectedValueOnce(new ApiError(403, 'Only staff can change consent'))
    const ui = await openNewForm('staff')
    await fillRequired(ui)

    await save(ui)

    expect(await screen.findByRole('alert')).toHaveTextContent('Only staff can change consent')
    expect(screen.getByRole('alert')).toHaveFocus()
  })

  it('a volunteer sees consent as "Not yet recorded", with no checkbox, and can save', async () => {
    const ui = await openNewForm('volunteer1')

    expect(screen.queryByRole('checkbox', { name: 'Consent given' })).not.toBeInTheDocument()
    expect(screen.getByText('Not yet recorded')).toBeInTheDocument()
    expect(screen.getByText('Only staff can change consent.')).toBeInTheDocument()

    await fillRequired(ui)
    await save(ui)

    // The mock, like the backend, would answer 403 if the form had sent consent.
    expect(await screen.findByText('Record saved.')).toBeInTheDocument()
  })

  it('Cancel goes back to the list without saving', async () => {
    const ui = await renderApp('/records', { loggedInAs: 'staff' })
    await ui.click(await screen.findByRole('link', { name: 'New record' }))
    await ui.type(await screen.findByLabelText(/^Full name/), 'Не се записва')

    await ui.click(screen.getByRole('link', { name: 'Cancel' }))

    await screen.findByText('10 records')
    expect(screen.queryByText('Record saved.')).not.toBeInTheDocument()
  })
})

describe('editing a record', () => {
  it('opens with the record filled in', async () => {
    await renderApp('/records/1/edit', { loggedInAs: 'staff' })

    expect(await screen.findByDisplayValue('Иван Петров Георгиев')).toBe(field('Full name'))
    expect(field('City')).toHaveValue('София')
    expect(field('Phone')).toHaveValue('02 000 0101')
    expect(screen.getByRole('checkbox', { name: 'Company' })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Shopping' })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Prepared food' })).not.toBeChecked()
    expect(slots()).toHaveLength(2)
    expect(within(slot(2)).getByLabelText('Day')).toHaveValue('thu')
    expect(within(slot(2)).getByLabelText('From')).toHaveValue('15:00')
    expect(screen.getByRole('checkbox', { name: 'Consent given' })).toBeChecked()
    expect(screen.getByText('New')).toBeInTheDocument() // the status, as text
  })

  it('saves a change and returns to the same filtered list', async () => {
    const ui = await renderApp('/records?status=new', { loggedInAs: 'staff' })
    await ui.click(await screen.findByRole('link', { name: 'Edit Иван Петров Георгиев' }))
    const city = await screen.findByDisplayValue('София')

    await ui.clear(city)
    await ui.type(city, 'Перник')
    await save(ui)

    expect(await screen.findByText('Record saved.')).toBeInTheDocument()
    const row = (await screen.findByRole('rowheader', { name: 'Иван Петров Георгиев' })).closest('tr')
    expect(within(row).getByRole('cell', { name: 'Перник' })).toBeInTheDocument()
    expect(screen.getByLabelText('Status')).toHaveValue('new') // the filter is still applied
  })

  it('a volunteer sees their record\'s consent as text and can still save it', async () => {
    const ui = await renderApp('/records/1/edit', { loggedInAs: 'volunteer1' })
    await screen.findByDisplayValue('Иван Петров Георгиев')

    expect(screen.queryByRole('checkbox', { name: 'Consent given' })).not.toBeInTheDocument()
    expect(screen.getByText('Given')).toBeInTheDocument()

    await ui.type(field('Notes'), ' Обади се.')
    await save(ui)

    expect(await screen.findByText('Record saved.')).toBeInTheDocument()
  })

  it("a volunteer opening another volunteer's record is told it isn't available", async () => {
    await renderApp('/records/3/edit', { loggedInAs: 'volunteer1' })

    expect(await screen.findByText('This record does not exist, or you do not have access to it.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument()
  })

  it('offers Try again when the record could not be loaded', async () => {
    vi.spyOn(api, 'getPensioner').mockRejectedValueOnce(new ApiError(0, 'The server could not be reached'))
    const ui = await renderApp('/records/1/edit', { loggedInAs: 'staff' })

    expect(await screen.findByRole('alert')).toHaveTextContent('The record could not be loaded.')
    await ui.click(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByDisplayValue('Иван Петров Георгиев')).toBeInTheDocument()
  })
})
