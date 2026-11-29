// Helpers for tests that replace the browser's fetch with a fake one.
import { vi } from 'vitest'

// Replaces the global fetch with a vi.fn(). Tell it what to answer with
// fetchMock.mockResolvedValue(...), and read what was sent from fetchMock.mock.calls.
// Undo it with vi.unstubAllGlobals() after each test.
export function stubFetch() {
  const fetchMock = vi.fn()
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

// A server answer with a JSON body.
export function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

// [url, options] of the n-th fetch call (0 = the first).
export function sentRequest(fetchMock, n = 0) {
  return fetchMock.mock.calls[n]
}
