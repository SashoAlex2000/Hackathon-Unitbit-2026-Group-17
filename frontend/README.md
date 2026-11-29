# Pomogni Dnes: frontend

The web UI for the "Pomogni Dnes" data entry app: React (JavaScript), built with Vite, using MUI components.

It talks to the backend only through `/api`. The Vite dev server forwards (proxies) those requests to the backend, so the browser only ever talks to http://localhost:5173.

## Run with Docker (the whole app)

From the repository root:

```
docker compose up --build
```

Then open http://localhost:5173. The frontend container runs the same Vite dev server as local development. In Docker, `/api` is forwarded to `http://backend:8000`.

## Run locally (for development)

You need **Node.js 22** (`node --version`).

```
cd frontend
npm install        # first time, and after package.json changes
npm run dev        # http://localhost:5173, reloads in the browser when you save a file
```

`/api` is forwarded to http://localhost:8000 by default, so start the backend too (see `backend/README.md`). To point it somewhere else, set `API_URL` before starting, e.g. in PowerShell: `$env:API_URL = "http://localhost:9000"; npm run dev`.

Log in with one of the backend's demo accounts: `staff`, `volunteer1` or `volunteer2`, password `demo1234` (see `backend/README.md`).

### Without the backend (mock mode)

```
npm run dev:mock
```

The app then uses a stand-in for the backend (`src/api/mockApi.js`) with synthetic data kept in memory. It behaves like the real API, including the login, the roles and the errors. A page reload resets the data. Log in with one of these users. The password for all of them is `demo`:

| User | Role | Sees |
|---|---|---|
| `staff` | staff | all records; can delete and export |
| `volunteer1`, `volunteer2` | volunteer | only their own records |

## Tests

```
npm test             # run all tests once
npm run test:watch   # re-run tests when files change
```

Tests use Vitest with React Testing Library, in a simulated browser page (jsdom).

## Other commands

| Command | What it does |
|---|---|
| `npm run lint` | Check the code for common mistakes (Oxlint) |
| `npm run build` | Production build into `dist/`. Not used by the prototype, only a quick check that everything compiles. |

## Folder layout

```
src/
├── main.jsx        entry point: theme, router, mounts <App />
├── App.jsx         which page is shown for which address
├── labels.js       all UI text, in one place
├── format.js       backend values -> screen text (dates, help reasons, city list)
├── recordFilters.js  the list filters and how they are kept in the address
├── recordForm.js   the add/edit form's logic: empty values, validation, where errors are shown
├── useFocusAfterRender.js  moves the keyboard focus once React has drawn a change
├── download.js     hands a file from the API to the browser as a download
├── theme.js        MUI theme: font size, colours, focus ring
├── api/            all communication with the backend (see below)
├── auth/           who is logged in (AuthProvider, useAuth) and page guards (RequireAuth, StaffOnly)
├── components/     shared parts (Layout, PageHeading; Loading; RecordFilters, RecordsTable; RecordForm, ScheduleEditor; DeleteRecordSection)
├── pages/          one file per screen
└── test/           setup.js runs before every test file; fakeFetch.js and renderApp.jsx are test helpers
```

### `src/api/`

Screens import only `api` from `src/api/index.js` and call e.g. `api.listPensioners({ city: 'София' })`. They never call `fetch` or touch the login token themselves.

| File | Job |
|---|---|
| `index.js` | Picks the real API or the mock (mock mode = `npm run dev:mock`) |
| `realApi.js` | One function per backend endpoint (login, records, export) |
| `mockApi.js`, `mockData.js` | The same functions on in-memory synthetic data |
| `http.js` | `fetch` wrapper: adds the token, turns errors into `ApiError` (`status`, `message`, `fieldErrors` for 422), handles 401 |
| `pensionerInput.js` | Reduces a record to the fields the backend accepts (it rejects any other field) |

**Login token:** kept in `sessionStorage`, so it survives a page refresh and is gone when the tab is closed. On any 401 the token is removed and the app is told to show the login screen.

### Login and roles (`src/auth/`)

- `AuthProvider` keeps the logged-in user (from `GET /api/auth/me`) for the whole app. Any component reads it with `useAuth()`.
- `RequireAuth` wraps every page except `/login`. Without a login it shows the login page, and after logging in it returns to the page that was asked for.
- When the backend answers 401 (e.g. the 8-hour token expired), the login page opens with "Your session has expired".
- Volunteers don't see *Export*, and `StaffOnly` shows them "Not available" if they open `/export` directly. **This is only for a clear UI.** The backend enforces the permissions.

### The add/edit form

- One form for `/records/new` and `/records/:id/edit`. After **Save** or **Cancel** it returns to the list it came from, with its filters.
- The browser checks the fields first (required, at least one help reason, phone characters, end time after start time), only to help the user. The backend checks everything again. Its 422 errors appear next to the matching field, e.g. overlapping time slots.
- **Consent:** only staff can change it. Volunteers see it as text, and the form sends the value unchanged (the backend answers 403 otherwise). Records without consent are still exported. The partner NGOs collect consent.
- **Delete (staff only):** at the bottom of the Edit page, not in the list, because deletes are rare (mostly when a person has died). It always asks first in a dialog that opens on **Cancel**. Afterwards the list shows "Record deleted.".

### Export (staff only)

- The **Export** page has the same filters as the list, plus the file format: **Excel (.xlsx)** for people (the default) or **CSV** for other systems.
- **Download export** sends `POST /api/export` (POST, because the backend marks the exported records as "Exported"). The browser saves the file under the backend's name, e.g. `pomogni-export-2026-11-29-0840-UTC.xlsx`, and the page says how many records were exported.
- All matching records are exported, also those without consent: the file has a consent column, and the partner NGOs collect consent.
- No matching records: "Nothing was exported", and no file. The duplicates report isn't built yet, because the backend has no endpoint for it.

## Accessibility

The users are NGO workers and volunteers, some of them older. Measures in the frontend (most are covered by tests, see `src/accessibility.test.jsx` and the page tests):

**Structure and screen readers**
- Semantic HTML: header, navigation, `main`, one `h1` per page, real tables with a caption and the name as each row's header, fieldsets with legends for checkbox and radio groups.
- A **skip link** ("Skip to main content") is the first Tab stop.
- **Moving to another page** puts the focus on the new page's heading and changes the browser tab title (e.g. "Edit record – Pomogni Dnes"), so screen readers announce the change.
- **Bulgarian data** (names, addresses, cities, notes) is marked `lang="bg"`, so screen readers pronounce it with a Bulgarian voice inside the English UI.
- **Live messages:** "Loading…", the number of records found, "Record saved." and export results are announced. Errors are announced as alerts.

**Forms**
- Every field has a **visible label**. Required fields are marked `*` and announced as required.
- **Errors appear under their field** and are linked to it (`aria-describedby`, `aria-invalid`). On Save, a summary appears at the top and the focus moves to the first field to fix.
- Native browser controls for dropdowns, dates and times, which screen readers and keyboards handle best.
- Schedule rows are named groups ("Time slot 2"). Adding a row moves the focus into it, and removing one moves it to "Add time slot".

**Keyboard and vision**
- The whole app works with the **keyboard alone**. A thick, dark **focus ring** shows where you are.
- After a search or "Clear filters", the focus stays on the button.
- The delete dialog keeps the focus inside, opens on **Cancel** (the safe choice), closes with Escape, and gives the focus back.
- **Larger text** (about 18 px), buttons in normal case (not ALL CAPS), and large click targets.
- High-contrast colours, and **status is written as a word** ("New", "Exported"), not shown by colour alone.

**Not done (time):** no automated checker (e.g. axe-core) and no full screen-reader session. To check by hand: use the app with Tab, Shift+Tab, Enter, Space and the arrow keys only, and ideally with NVDA (a free screen reader for Windows).

