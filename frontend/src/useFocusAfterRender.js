import { useCallback, useEffect, useRef } from 'react'

// Moves the keyboard focus to an element AFTER React has drawn the next change, for elements
// that don't exist yet (a new schedule row, an error message that is about to appear).
//   const focusLater = useFocusAfterRender()
//   focusLater('some-id'); setState(...)   -> after that render, #some-id gets the focus
export function useFocusAfterRender() {
  const target = useRef(null)

  // No dependency list: runs after every render, and acts only when a target is waiting.
  useEffect(() => {
    if (target.current) {
      document.getElementById(target.current)?.focus()
      target.current = null
    }
  })

  return useCallback((id) => {
    target.current = id
  }, [])
}
