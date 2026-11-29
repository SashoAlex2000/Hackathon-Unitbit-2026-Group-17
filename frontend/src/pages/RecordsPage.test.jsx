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

// The names in the table, top to bottom (each row's header cell is the name).
const rowNames = () => screen.getAllByRole('rowheader').map((cell) => cell.textContent)
const waitForCount = (text) => screen.findByText(text)

describe('the records table', () => {
  it('shows staff all records, newest first, with an "Entered by" column', async () => {
    await renderApp('/records', { loggedInAs: 'staff' })

    await waitForCount('10 records')
    expect(rowNames()).toHaveLength(10)
    expect(rowNames()[0]).toBe('Николина Георгиева Добрева') // created last
    expect(screen.getByRole('columnheader', { name: 'Entered by' })).toBeInTheDocument()
  })

  it('shows a volunteer only their own records, without "Entered by"', async () => {
    await renderApp('/records', { loggedInAs: 'volunteer1' })

    await waitForCount('4 records')
    expect(rowNames()).toEqual([
      'Тодор Христов Янков',
      'Стоян Димитров Илиев',
      'Мария Стоянова Димитрова',
      'Иван Петров Георгиев',
    ])
    expect(screen.queryByRole('columnheader', { name: 'Entered by' })).not.toBeInTheDocument()
  })

  it('writes out help reasons, status and date as words', async () => {
    await renderApp('/records', { loggedInAs: 'staff' })
    await waitForCount('10 records')

    const row = screen.getByRole('rowheader', { name: 'Иван Петров Георгиев' }).closest('tr')
    const cells = within(row).getAllByRole('cell').map((cell) => cell.textContent)
    expect(cells).toEqual(['София', 'Company, Shopping', 'New', '2 Oct 2026', 'Борис Ангелов', 'Edit'])
  })

  it('has an Edit link per record, named after the person, and a New record link', async () => {
    await renderApp('/records', { loggedInAs: 'staff' })
    await waitForCount('10 records')

    expect(screen.getByRole('link', { name: 'Edit Иван Петров Георгиев' })).toHaveAttribute('href', '/records/1/edit')
    expect(screen.getByRole('link', { name: 'New record' })).toHaveAttribute('href', '/records/new')
  })
})

describe('filters', () => {
  it('offers each city once, in alphabetical order ("София" and "софия" are one city)', async () => {
    await renderApp('/records', { loggedInAs: 'staff' })
    await waitForCount('10 records')

    const options = within(screen.getByLabelText('City')).getAllByRole('option')
    expect(options.map((option) => option.textContent)).toEqual([
      'All cities',
      'Бургас',
      'Варна',
      'Велико Търново',
      'Плевен',
      'Пловдив',
      'Русе',
      'София',
      'Стара Загора',
    ])
  })

  it('filters by city on Search, finding every spelling of it', async () => {
    const ui = await renderApp('/records', { loggedInAs: 'staff' })
    await waitForCount('10 records')

    await ui.selectOptions(screen.getByLabelText('City'), 'София')
    await ui.click(screen.getByRole('button', { name: 'Search' }))

    await waitForCount('3 records')
    expect(rowNames()).toEqual(['иван петров  георгиев', 'Елена Иванова Костова', 'Иван Петров Георгиев'])
  })

  it('combines help reason and status', async () => {
    const ui = await renderApp('/records', { loggedInAs: 'staff' })
    await waitForCount('10 records')

    await ui.selectOptions(screen.getByLabelText('Help reason'), 'Prepared food')
    await ui.selectOptions(screen.getByLabelText('Status'), 'New')
    await ui.click(screen.getByRole('button', { name: 'Search' }))

    await waitForCount('3 records')
    expect(rowNames()).toEqual(['Николина Георгиева Добрева', 'Радка Василева Петкова', 'Стоян Димитров Илиев'])
  })

  it('searches by part of the name when Enter is pressed', async () => {
    const ui = await renderApp('/records', { loggedInAs: 'staff' })
    await waitForCount('10 records')

    await ui.type(screen.getByLabelText('Name contains'), 'петров{Enter}')

    await waitForCount('2 records')
  })

  it('applies the filters in the address when the page opens', async () => {
    await renderApp('/records?status=exported', { loggedInAs: 'staff' })

    await waitForCount('2 records')
    expect(screen.getByLabelText('Status')).toHaveValue('exported')
  })

  it('Clear filters shows all records again and empties the form', async () => {
    const ui = await renderApp('/records?status=exported&q=мария', { loggedInAs: 'staff' })
    await waitForCount('1 record')

    await ui.click(screen.getByRole('button', { name: 'Clear filters' }))

    await waitForCount('10 records')
    expect(screen.getByLabelText('Status')).toHaveValue('')
    expect(screen.getByLabelText('Name contains')).toHaveValue('')
  })

  it('says so when nothing matches', async () => {
    await renderApp('/records?q=Несъществуващ', { loggedInAs: 'staff' })

    await waitForCount('0 records')
    expect(screen.getByText('No records match these filters.')).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })
})

describe('when loading fails', () => {
  it('shows an error with Try again, which loads the records', async () => {
    const failure = new ApiError(0, 'The server could not be reached')
    // Both requests made when the page opens (records and cities) fail once.
    vi.spyOn(api, 'listPensioners').mockRejectedValueOnce(failure).mockRejectedValueOnce(failure)
    const ui = await renderApp('/records', { loggedInAs: 'staff' })

    expect(await screen.findByRole('alert')).toHaveTextContent('The records could not be loaded.')

    await ui.click(screen.getByRole('button', { name: 'Try again' }))

    await waitForCount('10 records')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
