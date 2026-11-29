import { screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setToken } from '../api/http.js'
import { api, ApiError } from '../api/index.js'
import * as mockApi from '../api/mockApi.js'
import { logInWith, renderApp } from '../test/renderApp.jsx'

// Use the in-memory mock instead of the real backend (see src/api/mockApi.js).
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

const loginHeading = () => screen.findByRole('heading', { level: 1, name: 'Log in' })

describe('logging in', () => {
  it('sends a visitor who is not logged in to the login page, without the navigation', async () => {
    await renderApp('/records')

    expect(await loginHeading()).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Main' })).not.toBeInTheDocument()
  })

  it('logs in and shows the records page, with the user and role in the header', async () => {
    const ui = await renderApp('/login')

    await logInWith(ui, 'staff', 'demo')

    expect(await screen.findByRole('heading', { level: 1, name: 'Records' })).toBeInTheDocument()
    const name = screen.getByText('Елица Маринова')
    expect(name.parentElement).toHaveTextContent('Елица Маринова (Staff)')
    expect(name).toHaveAttribute('lang', 'bg') // read with a Bulgarian voice
  })

  it('returns to the page that was asked for', async () => {
    const ui = await renderApp('/export')

    await logInWith(ui, 'staff', 'demo')

    expect(await screen.findByRole('heading', { level: 1, name: 'Export' })).toBeInTheDocument()
  })

  it('marks empty fields, links the messages to them, and focuses the first one', async () => {
    const ui = await renderApp('/login')

    await logInWith(ui, '', '')

    const usernameField = screen.getByLabelText(/^User name/)
    const passwordField = screen.getByLabelText(/^Password/)
    expect(usernameField).toHaveAttribute('aria-invalid', 'true')
    expect(usernameField).toHaveAccessibleDescription('Enter your user name.')
    expect(passwordField).toHaveAccessibleDescription('Enter your password.')
    expect(usernameField).toHaveFocus()
  })

  it('on a wrong password: shows an alert, empties the password and focuses it', async () => {
    const ui = await renderApp('/login')

    await logInWith(ui, 'staff', 'wrong')

    expect(await screen.findByRole('alert')).toHaveTextContent('The user name or password is not correct.')
    const passwordField = screen.getByLabelText(/^Password/)
    expect(passwordField).toHaveValue('')
    expect(passwordField).toHaveFocus()
    expect(screen.getByLabelText(/^User name/)).toHaveValue('staff')
  })

  it.each([
    [0, 'The server could not be reached. Check your connection and try again.'],
    [500, 'Logging in did not work. Please try again.'],
  ])('explains a failed login with status %i', async (status, message) => {
    vi.spyOn(api, 'login').mockRejectedValueOnce(new ApiError(status, 'failed'))
    const ui = await renderApp('/login')

    await logInWith(ui, 'staff', 'demo')

    expect(await screen.findByRole('alert')).toHaveTextContent(message)
  })
})

describe('the session', () => {
  it('stays logged in after a page reload (the token is kept in sessionStorage)', async () => {
    await renderApp('/records', { loggedInAs: 'volunteer1' })

    expect((await screen.findByText('Борис Ангелов')).parentElement).toHaveTextContent('Борис Ангелов (Volunteer)')
  })

  it('a token that is no longer valid leads to the login page with a notice', async () => {
    setToken('mock-token-expired')

    await renderApp('/records')

    expect(await screen.findByRole('alert')).toHaveTextContent('Your session has expired. Please log in again.')
    expect(await loginHeading()).toBeInTheDocument()
  })

  it('after the session expired, logging in again returns to the same page', async () => {
    setToken('mock-token-expired')
    const ui = await renderApp('/records/1/edit')
    await loginHeading()

    await logInWith(ui, 'staff', 'demo')

    expect(await screen.findByRole('heading', { level: 1, name: 'Edit record' })).toBeInTheDocument()
  })

  it('Log out forgets the session and says so', async () => {
    const ui = await renderApp('/records', { loggedInAs: 'staff' })

    await ui.click(await screen.findByRole('button', { name: 'Log out' }))

    expect(await loginHeading()).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('You have logged out.')
    expect(mockApi.isLoggedIn()).toBe(false)
  })
})

describe('roles', () => {
  it('staff see Export in the navigation', async () => {
    await renderApp('/records', { loggedInAs: 'staff' })

    const nav = await screen.findByRole('navigation', { name: 'Main' })
    expect(within(nav).getByRole('link', { name: 'Export' })).toBeInTheDocument()
  })

  it('volunteers do not see Export in the navigation', async () => {
    await renderApp('/records', { loggedInAs: 'volunteer1' })

    const nav = await screen.findByRole('navigation', { name: 'Main' })
    expect(within(nav).getByRole('link', { name: 'Records' })).toBeInTheDocument()
    expect(within(nav).queryByRole('link', { name: 'Export' })).not.toBeInTheDocument()
  })

  it('a volunteer who opens /export directly gets a "not available" page', async () => {
    await renderApp('/export', { loggedInAs: 'volunteer1' })

    expect(await screen.findByRole('heading', { level: 1, name: 'Not available' })).toBeInTheDocument()
    expect(screen.getByText('This page is only available to staff.')).toBeInTheDocument()
  })
})
