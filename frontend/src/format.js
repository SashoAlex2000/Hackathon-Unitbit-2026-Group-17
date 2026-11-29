// Small helpers that turn backend values into text for the screen.
import { labels } from './labels.js'

const dateFormat = new Intl.DateTimeFormat(labels.dateLocale, { day: 'numeric', month: 'short', year: 'numeric' })

// '2026-11-27T20:35:37Z' (UTC, from the backend) -> '27 Nov 2026' (in the browser's time zone).
export function formatDate(isoText) {
  return dateFormat.format(new Date(isoText))
}

// ['company', 'shopping'] -> 'Company, Shopping'
export function formatHelpReasons(reasons) {
  return reasons.map((reason) => labels.helpReasons[reason] ?? reason).join(', ')
}

// The cities for the city filter: each city once, sorted alphabetically (Bulgarian order).
// "София", "софия" and " София " count as one city, shown in its most common spelling.
// That is enough, because the backend matches the city filter ignoring upper/lower case.
export function cityOptions(records) {
  const spellingsByCity = new Map()
  for (const { city } of records) {
    const spelling = city.trim()
    if (!spelling) {
      continue
    }
    const key = spelling.toLocaleLowerCase('bg')
    const spellings = spellingsByCity.get(key) ?? new Map()
    spellings.set(spelling, (spellings.get(spelling) ?? 0) + 1)
    spellingsByCity.set(key, spellings)
  }

  const mostCommon = (spellings) => [...spellings.entries()].sort((a, b) => b[1] - a[1])[0][0]
  return [...spellingsByCity.values()].map(mostCommon).sort((a, b) => a.localeCompare(b, 'bg'))
}
