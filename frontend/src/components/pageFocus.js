import { createContext } from 'react'

// Shared by Layout and PageHeading: a ref holding the path of the last page whose heading was
// shown (null before the first page). PageHeading moves the focus only when the path changed.
export const LastPageContext = createContext({ current: null })
