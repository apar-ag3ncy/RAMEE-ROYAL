import { useMemo, useRef, useState } from 'react'
import { line } from '../icons'
import type { DeskProps } from './DeskControls'
import { planGuestImport } from './guestImport.mjs'
import { roomLabel } from './model'
import './guestExcel.css'

const Sheet = line('M4 3h16v18H4ZM4 9h16M4 15h16M10 9v12')
type Rows = Awaited<ReturnType<typeof import('./guestWorkbook').readGuestFile>>
const labels = { add: 'New guest', assign: 'Update', match: 'Unchanged', error: 'Check row' }

export function GuestExcel({ data, busy, send }: DeskProps) {
  const picker = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<{ name: string; rows: Rows }>()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  // Recheck against the latest guest list whenever another desk saves a change.
  const plan = useMemo(() => file && planGuestImport(file.rows, data.guests), [file, data.guests])
  const added = plan?.rows.filter(r => r.status === 'add').length ?? 0
  const assigned = plan?.rows.filter(r => r.status === 'assign').length ?? 0
  const changes = added + assigned
  const blocked = !!plan?.errors.length || plan?.rows.some(r => r.status === 'error')
  const disabled = busy || loading

  async function choose(input: HTMLInputElement) {
    const selected = input.files?.[0]
    if (!selected) return
    input.value = ''
    setFile(undefined)
    setError('')
    setNotice('')
    setLoading(true)
    try {
      const { readGuestFile } = await import('./guestWorkbook')
      const rows = await readGuestFile(selected)
      if (!rows.length) throw new Error('Add guest details below the headings and try again.')
      setFile({ name: selected.name, rows })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Choose an Excel workbook and try again.')
    } finally {
      setLoading(false)
    }
  }

  async function download(template: boolean) {
    setError('')
    setLoading(true)
    try {
      const { guestWorkbook } = await import('./guestWorkbook')
      const rows = template ? [] : data.guests.map(({ name, room, stay }) => ({
        name, mobile: stay?.mobile ?? '', room,
      }))
      const link = document.createElement('a')
      link.href = URL.createObjectURL(guestWorkbook(rows))
      link.download = template ? 'guest-template.xlsx' : 'guest-list.xlsx'
      document.body.append(link)
      link.click()
      link.remove()
      setTimeout(() => URL.revokeObjectURL(link.href), 30000)
    } catch {
      setError('Couldn’t download the workbook. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  async function confirm() {
    if (disabled || !file || blocked || !changes) return
    setError('')
    const result = await send({ action: 'importGuests', rows: file.rows })
    if (result?.role === 'admin') {
      setFile(undefined)
      setNotice(`Guest list saved. ${result.guests.length} ${result.guests.length === 1 ? 'guest' : 'guests'} on file.`)
    }
  }

  return (
    <details className="desk-fold guest-excel">
      <summary><Sheet size={18} aria-hidden />Excel guest list</summary>
      <div className="excel-body">
        <p>Use one row per guest with a name and a unique phone number. Add the room number now or later.</p>
        <div className="desk-actions">
          <input type="file" hidden ref={picker} accept=".xlsx,.csv" aria-label="Guest workbook"
            onChange={e => choose(e.currentTarget)} disabled={disabled} />
          <button type="button" className="desk-primary" disabled={disabled} onClick={() => picker.current?.click()}>
            Choose Excel file
          </button>
          <button type="button" className="desk-light" disabled={disabled} onClick={() => download(true)}>
            Download template
          </button>
        </div>
        <small>Excel (.xlsx) or CSV · Up to 500 guests on the first sheet</small>
        {loading && <p role="status">Opening workbook…</p>}
        {error && <p className="desk-error" role="alert">{error}</p>}
        {notice && <p className="desk-request" role="status">{notice}</p>}
        {file && plan && (
          <div className="excel-review">
            <strong>{file.name}</strong>
            {blocked ? (
              <>
                <p className="desk-error" role="alert">Fix the rows below and choose the file again.</p>
                <ul className="excel-rows" aria-label="Import errors" tabIndex={0}>
                  {plan.errors.map((message, i) => <li key={i}>{message}</li>)}
                </ul>
              </>
            ) : (
              <>
                <p role="status">{added} new · {assigned} to update · {plan.rows.length - changes} unchanged</p>
                <ul className="excel-rows" aria-label="Import preview" tabIndex={0}>
                  {plan.rows.map(r => (
                    <li key={r.row}>
                      <div>{r.name}<br /><small>{r.mobile}</small></div>
                      <div>{roomLabel(r.room)}<br /><small>{labels[r.status]}</small></div>
                    </li>
                  ))}
                </ul>
                {changes === 0 && <p>All guests already match. No changes needed.</p>}
              </>
            )}
            <div className="desk-actions">
              <button type="button" className="desk-light" disabled={disabled} onClick={() => setFile(undefined)}>
                Cancel
              </button>
              <button type="button" className="desk-primary" disabled={disabled || blocked || !changes}
                onClick={confirm}>
                Confirm import
              </button>
            </div>
          </div>
        )}
        <div className="excel-export">
          <small>Keep this list private. Guests use their phone number as their password.</small>
          <button type="button" className="desk-light" disabled={disabled || !data.guests.length}
            onClick={() => download(false)}>
            Export guest list
          </button>
        </div>
      </div>
    </details>
  )
}
