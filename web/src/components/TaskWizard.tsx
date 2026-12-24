import { useState } from 'react'
import type { PendingTask } from '../store/tasks'
import './TaskWizard.css'

interface TaskWizardProps {
  today: string
  task?: PendingTask | null
  onClose: () => void
  onSave: (name: string, startDate: string, endDate?: string) => Promise<void>
}

export default function TaskWizard({ today, task, onClose, onSave }: TaskWizardProps) {
  const [name, setName] = useState(task?.title ?? '')
  const [details, setDetails] = useState(false)
  const [start, setStart] = useState(task?.startDate ?? '')
  const [end, setEnd] = useState(task?.endDate ?? '')
  const startDate = start || today
  const invalid = !!end && end < startDate

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!name.trim()) return
    if (!details) {
      setDetails(true)
      return
    }
    if (invalid) return
    await onSave(name.trim(), startDate, end || undefined)
    onClose()
  }

  return (
    <div
      className="task-wizard-overlay"
      onClick={event => { if (event.target === event.currentTarget) onClose() }}
      onKeyDown={event => { if (event.key === 'Escape') onClose() }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="task-wizard-title"
    >
      <div className="task-wizard-card">
        <div className="text-center small mb-1">Step {details ? 2 : 1} of 2</div>
        <h2 className="task-wizard-title" id="task-wizard-title">
          {details ? 'Task details' : task ? 'Edit Task' : 'Add Task'}
        </h2>
        <form onSubmit={handleSubmit}>
          {details ? (
            <>
              <label className="task-wizard-label" htmlFor="task-start">Start date (optional)</label>
              <input autoFocus type="date" id="task-start" className="task-wizard-input"
                value={start} onChange={event => setStart(event.target.value)}
                aria-describedby="task-start-help" />
              <small id="task-start-help" className="d-block mb-3 mt-1">Leave blank to start today.</small>
              <label className="task-wizard-label" htmlFor="task-end">End date (optional)</label>
              <input type="date" id="task-end" className="task-wizard-input"
                value={end} min={startDate} onChange={event => setEnd(event.target.value)}
                aria-invalid={invalid} aria-describedby={invalid ? 'task-date-error' : undefined} />
              {invalid && (
                <small id="task-date-error" className="text-danger" role="alert">
                  End date must be on or after the start date.
                </small>
              )}
            </>
          ) : (
            <>
              <label className="task-wizard-label" htmlFor="task-wizard-input">Task name</label>
              <input autoFocus id="task-wizard-input" className="task-wizard-input"
                placeholder="e.g. Buy groceries" value={name} onChange={event => setName(event.target.value)}
                data-testid="taskWizardInput" />
            </>
          )}
          <div className="task-wizard-actions">
            <button type="button" className="task-wizard-btn task-wizard-btn--cancel"
              onClick={() => details ? setDetails(false) : onClose()}>
              {details ? 'Back' : 'Cancel'}
            </button>
            <button type="submit" className="task-wizard-btn task-wizard-btn--ok"
              disabled={!name.trim() || (details && invalid)} data-testid="taskWizardOk">
              {details ? task ? 'Save' : 'Create Task' : 'Next'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
