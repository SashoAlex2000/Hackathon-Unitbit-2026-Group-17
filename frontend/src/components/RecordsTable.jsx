import { Button, Chip, Table, TableBody, TableCell, TableContainer, TableHead, TableRow } from '@mui/material'
import { Link as RouterLink, useLocation } from 'react-router'
import { formatDate, formatHelpReasons } from '../format.js'
import { labels } from '../labels.js'

// Hidden on screen, but read by screen readers (used for the table's caption).
const visuallyHidden = {
  position: 'absolute',
  width: 1,
  height: 1,
  overflow: 'hidden',
  clip: 'rect(0 0 0 0)',
  whiteSpace: 'nowrap',
}

// The records list. showCreatedBy: the "Entered by" column, for staff (who see everyone's records).
export default function RecordsTable({ records, showCreatedBy }) {
  const columns = labels.records.columns
  // The Edit form returns to this exact list (with its filters) after saving or Cancel.
  const location = useLocation()
  const listAddress = location.pathname + location.search
  return (
    // Scrolls sideways on narrow screens instead of squeezing the columns.
    <TableContainer sx={{ overflowX: 'auto' }}>
      <Table>
        <caption style={visuallyHidden}>{labels.records.tableCaption}</caption>
        <TableHead>
          <TableRow>
            <TableCell>{columns.name}</TableCell>
            <TableCell>{columns.city}</TableCell>
            <TableCell>{columns.helpReasons}</TableCell>
            <TableCell>{columns.status}</TableCell>
            <TableCell>{columns.createdAt}</TableCell>
            {showCreatedBy && <TableCell>{columns.createdBy}</TableCell>}
            <TableCell>{columns.actions}</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {records.map((record) => (
            <TableRow key={record.id} hover>
              {/* The name is the row's header: screen readers say it when moving across a row.
                  lang="bg" on Bulgarian data: read with a Bulgarian voice, in the English UI. */}
              <TableCell component="th" scope="row" lang="bg" sx={{ fontWeight: 600 }}>
                {record.full_name}
              </TableCell>
              <TableCell lang="bg">{record.city}</TableCell>
              <TableCell>{formatHelpReasons(record.help_reasons)}</TableCell>
              <TableCell>
                {/* The status is written out, so it doesn't rely on colour alone. */}
                <Chip
                  label={labels.statuses[record.status] ?? record.status}
                  color={record.status === 'exported' ? 'success' : 'default'}
                  variant={record.status === 'exported' ? 'filled' : 'outlined'}
                />
              </TableCell>
              <TableCell>
                <time dateTime={record.created_at}>{formatDate(record.created_at)}</time>
              </TableCell>
              {showCreatedBy && <TableCell lang="bg">{record.created_by.full_name}</TableCell>}
              <TableCell>
                <Button
                  component={RouterLink}
                  to={`/records/${record.id}/edit`}
                  state={{ back: listAddress }}
                  variant="outlined"
                  aria-label={labels.records.editLabel(record.full_name)}
                >
                  {labels.records.edit}
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  )
}
