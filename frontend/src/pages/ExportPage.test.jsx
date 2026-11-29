import { screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api, ApiError } from '../api/index.js'
import * as mockApi from '../api/mockApi.js'
import { saveFile } from '../download.js'
import { renderApp } from '../test/renderApp.jsx'

// Use the in-memory mock instead of the real backend (data: src/api/mockData.js).
vi.mock('../api/index.js', async (importOriginal) => ({
  ...(await importOriginal()),
  api: { ...(await import('../api/mockApi.js')) },
}))
// Don't really download files in tests; just record what would be saved.
vi.mock('../download.js', () => ({ saveFile: vi.fn() }))

beforeEach(() => {
  mockApi.resetMockData()
  vi.clearAllMocks()
})

afterEach(() => {
  vi.restoreAllMocks()
})

async function openExport() {
  const ui = await renderApp('/export', { loggedInAs: 'staff' })
  await screen.findByRole('heading', { level: 1, name: 'Export' })
  // Wait for the city list, loaded from the records.
  await within(screen.getByLabelText('City')).findByRole('option', { name: 'София' })
  return ui
}

const download = (ui) => ui.click(screen.getByRole('button', { name: 'Download export' }))
const result = () => screen.getByRole('status')

describe('the Export page', () => {
  it('explains the rules and offers the filters and the file format (Excel by default)', async () => {
    await openExport()

    expect(screen.getByText(/also those without consent/)).toBeInTheDocument()
    expect(screen.getByRole('form', { name: 'Export options' })).toBeInTheDocument()
    const format = screen.getByRole('group', { name: 'File format' })
    expect(within(format).getByRole('radio', { name: 'Excel (.xlsx), for people' })).toBeChecked()
    expect(within(format).getByRole('radio', { name: 'CSV, for other systems' })).not.toBeChecked()
  })

  it('exports with the chosen filters and format, saves the file and says how many', async () => {
    const exportSpy = vi.spyOn(api, 'exportPensioners')
    const ui = await openExport()

    await ui.selectOptions(screen.getByLabelText('City'), 'София')
    await ui.click(screen.getByRole('radio', { name: 'CSV, for other systems' }))
    await download(ui)

    expect(await within(result()).findByText(/3 records exported/)).toHaveTextContent(
      '3 records exported to pomogni-export-mock.csv. They are now marked as "Exported".',
    )
    expect(exportSpy).toHaveBeenCalledWith({ city: 'София', help_reason: '', status: '', q: '' }, 'csv')
    expect(saveFile).toHaveBeenCalledWith(expect.any(Blob), 'pomogni-export-mock.csv')
  })

  it('the exported records then show as "Exported" in the list', async () => {
    const ui = await openExport()
    await ui.selectOptions(screen.getByLabelText('City'), 'София')
    await download(ui)
    await within(result()).findByText(/3 records exported/)

    await ui.click(screen.getByRole('link', { name: 'Records' }))
    await screen.findByText('10 records')
    await ui.selectOptions(screen.getByLabelText('Status'), 'Exported')
    await ui.click(screen.getByRole('button', { name: 'Search' }))

    expect(await screen.findByText('5 records')).toBeInTheDocument() // 2 before + 3 from София
  })

  it('says so when no records match, and saves no file', async () => {
    const ui = await openExport()

    await ui.type(screen.getByLabelText('Name contains'), 'Несъществуващ')
    await download(ui)

    expect(await within(result()).findByText('No records match these filters. Nothing was exported.')).toBeInTheDocument()
    expect(saveFile).not.toHaveBeenCalled()
  })

  it('explains when the server cannot be reached', async () => {
    vi.spyOn(api, 'exportPensioners').mockRejectedValueOnce(new ApiError(0, 'unreachable'))
    const ui = await openExport()

    await download(ui)

    expect(
      await within(result()).findByText('The server could not be reached. Check your connection and try again.'),
    ).toBeInTheDocument()
  })

  it('Clear filters empties the form and the last result', async () => {
    const ui = await openExport()
    await ui.type(screen.getByLabelText('Name contains'), 'Несъществуващ')
    await download(ui)
    await within(result()).findByText(/Nothing was exported/)

    await ui.click(screen.getByRole('button', { name: 'Clear filters' }))

    expect(screen.getByLabelText('Name contains')).toHaveValue('')
    expect(result()).toBeEmptyDOMElement()
  })
})
