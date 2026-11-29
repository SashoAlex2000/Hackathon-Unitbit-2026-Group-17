import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { saveFile } from './download.js'

// The test browser (jsdom) can't make links to files in memory, so these two are faked.
const original = { create: URL.createObjectURL, revoke: URL.revokeObjectURL }

beforeEach(() => {
  vi.useFakeTimers()
  URL.createObjectURL = vi.fn(() => 'blob:test-file')
  URL.revokeObjectURL = vi.fn()
})

afterEach(() => {
  URL.createObjectURL = original.create
  URL.revokeObjectURL = original.revoke
  vi.useRealTimers()
  vi.restoreAllMocks()
})

it('clicks a temporary download link with the file name, then frees the memory', () => {
  let clicked = null
  // Record what was clicked instead of letting jsdom try to follow the link.
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function recordClick() {
    clicked = { href: this.href, download: this.download, inPage: document.body.contains(this) }
  })
  const file = new Blob(['data'])

  saveFile(file, 'pomogni-export-2026-11-29-0740-UTC.xlsx')

  expect(URL.createObjectURL).toHaveBeenCalledWith(file)
  expect(clicked).toEqual({ href: 'blob:test-file', download: 'pomogni-export-2026-11-29-0740-UTC.xlsx', inPage: true })
  expect(document.querySelector('a[download]')).toBeNull() // the link is gone again
  expect(URL.revokeObjectURL).not.toHaveBeenCalled()

  vi.runAllTimers()

  expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:test-file')
})
