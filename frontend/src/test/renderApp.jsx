import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import App from '../App.jsx'
import * as mockApi from '../api/mockApi.js'
import { MOCK_PASSWORD } from '../api/mockData.js'

// Renders the whole app at the address `path`, optionally already logged in.
// The test file must first swap the real API for the mock, with:
//
//   vi.mock('<path to>/api/index.js', async (importOriginal) => ({
//     ...(await importOriginal()),
//     api: { ...(await import('<path to>/api/mockApi.js')) },
//   }))
//
// Returns a user-event object (called `ui` in the tests) that clicks and types like a person.
export async function renderApp(path, { loggedInAs } = {}) {
  if (loggedInAs) {
    await mockApi.login(loggedInAs, MOCK_PASSWORD)
  }
  const ui = userEvent.setup()
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )
  return ui
}

// Fills in the login form and submits it.
export async function logInWith(ui, username, password) {
  if (username) {
    await ui.type(await screen.findByLabelText(/^User name/), username)
  }
  if (password) {
    await ui.type(screen.getByLabelText(/^Password/), password)
  }
  await ui.click(screen.getByRole('button', { name: 'Log in' }))
}
