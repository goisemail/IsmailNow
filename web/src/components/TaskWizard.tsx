import WizardProgress from './WizardProgress'
import { useState } from 'react'
import { groupKey } from '../lib/taskGroups'
import { useTasksStore, type PendingTask } from '../store/tasks'
import './TaskWizard.css'

interface TaskWizardProps {
  today: string
  task?: PendingTask | null
  initialGroup?: string
  onClose: () => void
  onSave: (name: string, startDate: string, endDate?: string, groupName?: string) => Promise<void>
}

export default function TaskWizard({ today, task, initialGroup, onClose, onSave }: TaskWizardProps) {
  const [name, setName] = useState(task?.title ?? '')
  const [details, setDetails] = useState(false)
  const [start, setStart] = useState(task?.startDate)
  const [end, setEnd] = useState(task?.endDate ?? '')
  const groups = useTasksStore(state => state.groups.names)
  const createGroup = useTasksStore(state => state.createGroup)
  const [group, setGroup] = useState((task ? task.groupName : initialGroup) ?? '')
  const [creating, setCreating] = useState(false)
  const [draft, setDraft] = useState('')
  const selected = groups.find(item => groupKey(item) === groupKey(group)) ?? ''
  const duplicate = groups.some(item => groupKey(item) === groupKey(draft))
  const reserved = ['default (no group)', '+ create new group'].includes(groupKey(draft))

  const addGroup = () => {
    if (!draft.trim() || duplicate || reserved) return
    createGroup(draft.trim())
    setGroup(draft.trim())
    setDraft('')
    setCreating(false)
  }

  const startDate = start || today
  const invalidStart = !!task?.completedDate && startDate > task.completedDate
  const invalidEnd = !!end && end < startDate
  const invalid = invalidStart || invalidEnd

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!name.trim()) return
    if (!details) {
      setDetails(true)
      return
    }
    if (invalid || creating) return
    await onSave(name.trim(), startDate, end || undefined, selected || undefined)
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
        <WizardProgress current={details ? 2 : 1} total={2} />
        <h2 className="task-wizard-title" id="task-wizard-title">
          {details ? 'Task details' : task ? 'Edit Task' : 'Add Task'}
        </h2>
        <form onSubmit={handleSubmit}>
          {details ? (
            <>
              <label className="task-wizard-label" htmlFor="task-start">Start date (optional)</label>
              <input autoFocus type="date" id="task-start" className="task-wizard-input"
                value={start ?? today} max={task?.completedDate} onChange={event => setStart(event.target.value)}
                aria-invalid={invalidStart} aria-describedby={invalidStart ? 'task-start-error' : undefined} />
              {invalidStart && (
                <small id="task-start-error" className="text-danger" role="alert">
                  Start date must be on or before completion ({task?.completedDate}).
                </small>
              )}
              <label className="task-wizard-label mt-3" htmlFor="task-end">End date (optional)</label>
              <input type="date" id="task-end" className="task-wizard-input"
                value={end} min={startDate} onChange={event => setEnd(event.target.value)}
                aria-invalid={invalidEnd} aria-describedby={invalidEnd ? 'task-date-error' : undefined} />
              {invalidEnd && (
                <small id="task-date-error" className="text-danger" role="alert">
                  End date must be on or after the start date.
                </small>
              )}
              <label className="task-wizard-label mt-3" htmlFor="task-group">Group (optional)</label>
              <select id="task-group" className="task-wizard-input"
                value={creating ? 'create' : selected ? 'group:' + selected : ''}
                onChange={event => {
                  const value = event.target.value
                  setCreating(value === 'create')
                  if (value !== 'create') setGroup(value.slice('group:'.length))
                }}>
                <option value="">Default (No group)</option>
                {groups.map(item => <option key={item} value={'group:' + item}>{item}</option>)}
                <option value="create">+ Create new group</option>
              </select>
              {creating && (
                <>
                  <label className="task-wizard-label mt-3" htmlFor="task-group-name">Group name</label>
                  <div className="d-flex gap-2">
                    <input autoFocus id="task-group-name" className="task-wizard-input"
                      value={draft} onChange={event => setDraft(event.target.value)}
                      onKeyDown={event => {
                        if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                          event.preventDefault()
                          addGroup()
                        }
                      }} />
                    <button type="button" className="task-wizard-btn task-wizard-btn--ok"
                      disabled={!draft.trim() || duplicate || reserved} onClick={addGroup}>
                      Create
                    </button>
                  </div>
                  {(duplicate || reserved) && (
                    <small role="alert">
                      {duplicate ? 'This group already exists. Select it above.' : 'Choose another group name.'}
                    </small>
                  )}
                </>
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
              disabled={!name.trim() || (details && (invalid || creating))} data-testid="taskWizardOk">
              {details ? task ? 'Save' : 'Create Task' : 'Next'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
