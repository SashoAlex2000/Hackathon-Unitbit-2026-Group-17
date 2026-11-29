// Hands a file that came from the API (a Blob) to the browser as a download, under `filename`.
// How: a temporary link to the file in memory, with the `download` attribute, clicked once.
export function saveFile(blob, filename) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename || 'export'
  document.body.append(link)
  link.click()
  link.remove()
  // Free the memory once the browser has started the download.
  setTimeout(() => URL.revokeObjectURL(url), 0)
}
