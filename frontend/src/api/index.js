// The one place screens import the API from:  import { api } from '../api'
//
// `npm run dev:mock` starts Vite in "mock" mode: the app then works on the in-memory
// mock instead of the backend. Both have the same functions, so screens don't change.
import * as mockApi from './mockApi.js'
import * as realApi from './realApi.js'

export const usingMock = import.meta.env.MODE === 'mock'

export const api = usingMock ? mockApi : realApi

export { ApiError, FORM_ERROR_KEY, onUnauthorized } from './http.js'
