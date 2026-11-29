import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Divider,
  Typography,
} from '@mui/material'
import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { api } from '../api/index.js'
import { labels } from '../labels.js'

const text = labels.delete

// A failed delete (an ApiError, other than 401) -> a message inside the dialog.
function deleteErrorMessage(error) {
  if (error?.status === 0) {
    return text.serverUnreachable
  }
  if (error?.status === 404) {
    return text.notFound
  }
  if (error?.status === 403) {
    // The backend says why, e.g. "Only staff can delete records".
    return error.message
  }
  return text.failed
}

// The bottom of the Edit page, for staff only: a Delete button and its confirmation dialog.
// Deletes are rare (1-2 a month, mostly when a person has died), so the button is kept away
// from the records list and always asks first.
//   record: the stored record (its name and city are shown in the question)
export default function DeleteRecordSection({ record }) {
  const navigate = useNavigate()
  const location = useLocation()
  // The list (with its filters) the user came from.
  const backTo = location.state?.back ?? '/records'

  const [open, setOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState(null)

  function close() {
    if (!deleting) {
      setOpen(false)
      setError(null)
    }
  }

  async function confirmDelete() {
    if (deleting) {
      return
    }
    setDeleting(true)
    setError(null)
    try {
      await api.deletePensioner(record.id)
      navigate(backTo, { state: { notice: 'deleted' } })
    } catch (failure) {
      setDeleting(false)
      // (On a 401 the app goes to the login page by itself.)
      if (failure.status !== 401) {
        setError(deleteErrorMessage(failure))
      }
    }
  }

  return (
    <Box component="section" aria-labelledby="delete-heading" sx={{ mt: 6, maxWidth: 760 }}>
      <Divider sx={{ mb: 3 }} />
      <Typography id="delete-heading" variant="h2" gutterBottom>
        {text.title}
      </Typography>
      <Typography gutterBottom>{text.hint}</Typography>
      <Button variant="outlined" color="error" size="large" onClick={() => setOpen(true)}>
        {text.open}
      </Button>

      {/* MUI's Dialog: role="dialog", keeps the focus inside while open, closes with Escape,
          and gives the focus back to the "Delete record…" button when it closes. */}
      <Dialog open={open} onClose={close} aria-labelledby="delete-dialog-title" aria-describedby="delete-dialog-text">
        <DialogTitle id="delete-dialog-title">{text.dialogTitle}</DialogTitle>
        <DialogContent>
          {error && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {error}
            </Alert>
          )}
          {/* lang="bg" on the name and city: read with a Bulgarian voice inside the English sentence. */}
          <DialogContentText id="delete-dialog-text">
            {text.questionStart} <span lang="bg">{record.full_name}</span> (<span lang="bg">{record.city}</span>)
            {text.questionEnd}
          </DialogContentText>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          {/* autoFocus: the dialog opens on Cancel, the safe choice. */}
          <Button onClick={close} autoFocus variant="outlined" size="large">
            {text.cancel}
          </Button>
          <Button onClick={confirmDelete} variant="contained" color="error" size="large">
            {deleting ? text.deleting : text.confirm}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}
