import { screen, waitFor, within } from '@testing-library/react'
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

// Record 1 in the mock data: Иван Петров Георгиев, София (entered by volunteer1).
async function openEditAsStaff(path = '/records/1/edit') {
  const ui = await renderApp(path, { loggedInAs: 'staff' })
  await screen.findByDisplayValue('Иван Петров Георгиев')
  return ui
}

const openButton = () => screen.getByRole('button', { name: 'Delete record…' })
const dialogClosed = () => waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

describe('deleting a record (staff, on the Edit page)', () => {
  it('asks first, naming the person and city, with the focus on Cancel', async () => {
    const ui = await openEditAsStaff()

    expect(screen.getByRole('heading', { level: 2, name: 'Delete this record' })).toBeInTheDocument()
    await ui.click(openButton())

    const dialog = await screen.findByRole('dialog', { name: 'Delete this record?' })
    expect(dialog).toHaveAccessibleDescription(
      'Delete the record of Иван Петров Георгиев (София)? This cannot be undone.',
    )
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toHaveFocus()
  })

  it('Cancel closes the dialog, keeps the record and returns the focus to the button', async () => {
    const ui = await openEditAsStaff()
    await ui.click(openButton())

    await ui.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancel' }))

    await dialogClosed()
    expect(openButton()).toHaveFocus()
    expect(await mockApi.getPensioner(1)).toMatchObject({ full_name: 'Иван Петров Георгиев' })
  })

  it('Escape closes the dialog without deleting', async () => {
    const ui = await openEditAsStaff()
    await ui.click(openButton())
    await screen.findByRole('dialog')

    await ui.keyboard('{Escape}')

    await dialogClosed()
    expect(await mockApi.getPensioner(1)).toBeTruthy()
  })

  it('deletes on confirm and returns to the same filtered list with "Record deleted."', async () => {
    const ui = await renderApp('/records?status=new', { loggedInAs: 'staff' })
    await ui.click(await screen.findByRole('link', { name: 'Edit Иван Петров Георгиев' }))
    await ui.click(await screen.findByRole('button', { name: 'Delete record…' }))

    await ui.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete record' }))

    expect(await screen.findByText('Record deleted.')).toBeInTheDocument()
    await screen.findByText('7 records') // 8 "new" records before
    expect(screen.queryByRole('rowheader', { name: 'Иван Петров Георгиев' })).not.toBeInTheDocument()
    expect(screen.getByLabelText('Status')).toHaveValue('new')
    await expect(mockApi.getPensioner(1)).rejects.toMatchObject({ status: 404 })
  })

  it.each([
    [new ApiError(403, 'Only staff can delete records'), 'Only staff can delete records'],
    [new ApiError(404, 'Pensioner not found'), 'This record no longer exists.'],
    [new ApiError(0, 'unreachable'), 'The server could not be reached. Check your connection and try again.'],
  ])('shows a failure inside the dialog and keeps it open (%s)', async (failure, message) => {
    vi.spyOn(api, 'deletePensioner').mockRejectedValueOnce(failure)
    const ui = await openEditAsStaff()
    await ui.click(openButton())

    const dialog = await screen.findByRole('dialog')
    await ui.click(within(dialog).getByRole('button', { name: 'Delete record' }))

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(message)
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })
})

describe('who sees the Delete button', () => {
  it('volunteers never do, not even on their own record', async () => {
    await renderApp('/records/1/edit', { loggedInAs: 'volunteer1' })
    await screen.findByDisplayValue('Иван Петров Георгиев')

    expect(screen.queryByRole('button', { name: 'Delete record…' })).not.toBeInTheDocument()
  })

  it('not on the New record page', async () => {
    await renderApp('/records/new', { loggedInAs: 'staff' })
    await screen.findByRole('heading', { level: 1, name: 'New record' })

    expect(screen.queryByRole('button', { name: 'Delete record…' })).not.toBeInTheDocument()
  })
})
