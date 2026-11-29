// Runs before every test file (see `test.setupFiles` in vite.config.js).
import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

// The import above adds DOM matchers such as toBeInTheDocument() and toHaveAttribute().
// After each test: remove what it rendered and forget any login token, so tests don't affect each other.
afterEach(() => {
  cleanup()
  sessionStorage.clear()
})
