import { screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as mockApi from './api/mockApi.js'
import { renderApp } from './test/renderApp.jsx'

// Use the in-memory mock instead of the real backend (see src/api/mockApi.js).
vi.mock('./api/index.js', async (importOriginal) => ({
  ...(await importOriginal()),
  api: { ...(await import('./api/mockApi.js')) },
}))

beforeEach(() => {
  mockApi.resetMockData()
})

describe('App shell (logged in as staff)', () => {
  it('has a skip link, main navigation and a main landmark', async () => {
    await renderApp('/records', { loggedInAs: 'staff' })
    await screen.findByRole('heading', { level: 1, name: 'Records' })

    expect(screen.getByRole('link', { name: 'Skip to main content' })).toHaveAttribute('href', '#main')
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main')

    const nav = screen.getByRole('navigation', { name: 'Main' })
    expect(within(nav).getByRole('link', { name: 'Records' })).toHaveAttribute('aria-current', 'page')
    expect(within(nav).getByRole('link', { name: 'Export' })).not.toHaveAttribute('aria-current')
  })

  it('opens the records list at /', async () => {
    await renderApp('/', { loggedInAs: 'staff' })
    expect(await screen.findByRole('heading', { level: 1, name: 'Records' })).toBeInTheDocument()
  })

  it('goes to the Export page from the navigation', async () => {
    const ui = await renderApp('/records', { loggedInAs: 'staff' })

    await ui.click(await screen.findByRole('link', { name: 'Export' }))

    expect(screen.getByRole('heading', { level: 1, name: 'Export' })).toBeInTheDocument()
  })

  it('shows the edit page for /records/:id/edit', async () => {
    await renderApp('/records/7/edit', { loggedInAs: 'staff' })
    expect(await screen.findByRole('heading', { level: 1, name: 'Edit record' })).toBeInTheDocument()
  })

  it('shows a not-found page with a way back for unknown addresses', async () => {
    await renderApp('/no-such-page', { loggedInAs: 'staff' })
    expect(await screen.findByRole('heading', { level: 1, name: 'Page not found' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Go to the records list' })).toHaveAttribute('href', '/records')
  })
})
