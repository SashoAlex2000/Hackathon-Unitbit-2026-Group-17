import { Navigate, Route, Routes } from 'react-router'
import AuthProvider from './auth/AuthProvider.jsx'
import { RequireAuth, StaffOnly } from './auth/guards.jsx'
import Layout from './components/Layout.jsx'
import ExportPage from './pages/ExportPage.jsx'
import LoginPage from './pages/LoginPage.jsx'
import NotFoundPage from './pages/NotFoundPage.jsx'
import RecordFormPage from './pages/RecordFormPage.jsx'
import RecordsPage from './pages/RecordsPage.jsx'

// Which page is shown for which address (URL). All pages share the Layout frame.
// Every page except /login needs a login (RequireAuth). Export is for staff only.
// The router itself (<BrowserRouter>) is added in main.jsx, so tests can use a
// <MemoryRouter> with a chosen start address instead.
export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route element={<Layout />}>
          <Route path="login" element={<LoginPage />} />
          <Route element={<RequireAuth />}>
            <Route index element={<Navigate to="/records" replace />} />
            <Route path="records" element={<RecordsPage />} />
            <Route path="records/new" element={<RecordFormPage />} />
            <Route path="records/:id/edit" element={<RecordFormPage />} />
            <Route
              path="export"
              element={
                <StaffOnly>
                  <ExportPage />
                </StaffOnly>
              }
            />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Route>
      </Routes>
    </AuthProvider>
  )
}
