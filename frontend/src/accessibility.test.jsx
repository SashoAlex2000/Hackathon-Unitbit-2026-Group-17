import { screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as mockApi from './api/mockApi.js'
import { logInWith, renderApp } from './test/renderApp.jsx'

// Use the in-memory mock instead of the real backend (data: src/api/mockData.js).
vi.mock('./api/index.js', async (importOriginal) => ({
  ...(await importOriginal()),
  api: { ...(await import('./api/mockApi.js')) },
}))

beforeEach(() => {
  mockApi.resetMockData()
})

const heading = (name) => screen.findByRole('heading', { level: 1, name })

describe('moving between pages', () => {
  it('names the browser tab after the page, but leaves the focus alone on the first page', async () => {
    await renderApp('/records', { loggedInAs: 'staff' })

    expect(await heading('Records')).not.toHaveFocus()
    expect(document.title).toBe('Records – Pomogni Dnes')
  })

  it('moves the focus to the new page heading and renames the tab', async () => {
    const ui = await renderApp('/records', { loggedInAs: 'staff' })
    await heading('Records')

    await ui.click(screen.getByRole('link', { name: 'Export' }))

    expect(await heading('Export')).toHaveFocus()
    expect(document.title).toBe('Export – Pomogni Dnes')
  })

  it('after logging in, the focus is on the heading of the page that opens', async () => {
    const ui = await renderApp('/records')
    expect(await heading('Log in')).not.toHaveFocus() // the first page

    await logInWith(ui, 'staff', 'demo')

    expect(await heading('Records')).toHaveFocus()
  })

  it('Clear filters keeps the focus on the Clear button', async () => {
    const ui = await renderApp('/records?status=exported', { loggedInAs: 'staff' })
    await screen.findByText('2 records')

    await ui.click(screen.getByRole('button', { name: 'Clear filters' }))

    await screen.findByText('10 records')
    expect(screen.getByRole('button', { name: 'Clear filters' })).toHaveFocus()
  })

  it('a search on the records list keeps the focus on Search (only the filters changed)', async () => {
    const ui = await renderApp('/records', { loggedInAs: 'staff' })
    await screen.findByText('10 records')

    await ui.selectOptions(screen.getByLabelText('Status'), 'Exported')
    await ui.click(screen.getByRole('button', { name: 'Search' }))

    await screen.findByText('2 records')
    expect(screen.getByRole('button', { name: 'Search' })).toHaveFocus()
    expect(screen.getByRole('heading', { level: 1, name: 'Records' })).not.toHaveFocus()
  })
})

describe('Bulgarian data is marked as Bulgarian (lang="bg")', () => {
  it('in the table: names, cities and "Entered by"', async () => {
    await renderApp('/records', { loggedInAs: 'staff' })
    await screen.findByText('10 records')

    const nameCell = screen.getByRole('rowheader', { name: 'Иван Петров Георгиев' })
    const cells = within(nameCell.closest('tr')).getAllByRole('cell')
    expect(nameCell).toHaveAttribute('lang', 'bg')
    expect(cells[0]).toHaveAttribute('lang', 'bg') // city
    expect(cells[4]).toHaveAttribute('lang', 'bg') // entered by
    expect(cells[1]).not.toHaveAttribute('lang') // help reasons: English UI text
  })

  it('in the city filter and the name search', async () => {
    await renderApp('/records', { loggedInAs: 'staff' })
    const sofia = await within(await screen.findByLabelText('City')).findByRole('option', { name: 'София' })

    expect(sofia).toHaveAttribute('lang', 'bg')
    expect(screen.getByLabelText('Name contains')).toHaveAttribute('lang', 'bg')
  })

  it('in the form: name, address, city and notes (not the phone)', async () => {
    await renderApp('/records/1/edit', { loggedInAs: 'staff' })
    await screen.findByDisplayValue('Иван Петров Георгиев')

    for (const label of ['Full name', 'Address', 'City', 'Notes']) {
      expect(screen.getByLabelText(new RegExp(`^${label}`))).toHaveAttribute('lang', 'bg')
    }
    expect(screen.getByLabelText(/^Phone/)).not.toHaveAttribute('lang')
  })

  it('in the delete question: the name and city inside the English sentence', async () => {
    const ui = await renderApp('/records/1/edit', { loggedInAs: 'staff' })
    await screen.findByDisplayValue('Иван Петров Георгиев')

    await ui.click(screen.getByRole('button', { name: 'Delete record…' }))

    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('Иван Петров Георгиев')).toHaveAttribute('lang', 'bg')
    expect(within(dialog).getByText('София')).toHaveAttribute('lang', 'bg')
  })
})
