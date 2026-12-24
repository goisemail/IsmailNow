import type { ReactNode } from 'react'
import type { PendingTask } from '../store/tasks'
import { getContrastingAccentColor } from '../utils/color'
import './TaskTile.css'

interface TaskTileProps {
  task: PendingTask
  today: string
  completed: boolean
  showStart?: boolean
  testId: string
  children: ReactNode
}

function displayDate(date: string) {
  return new Date(date + 'T00:00:00').toLocaleDateString(undefined, {
    day: 'numeric', month: 'short', year: 'numeric',
  })
}

export default function TaskTile({ task, today, completed, showStart, testId, children }: TaskTileProps) {
  const { startDate, endDate } = task
  const dueToday = !task.completedDate && endDate === today
  const pastDue = !task.completedDate && endDate && endDate < today
  const reminder = dueToday ? ' task-due-today' : pastDue ? ' task-past-due' : ''

  return (
    <div className={'task-row' + reminder} data-testid={testId}>
      <span className="task-color-bar" style={{ backgroundColor: getContrastingAccentColor(task.backgroundColor) }} aria-hidden="true" />
      <div className="task-copy">
        <span className={'task-title' + (completed ? ' completed' : '')}>
          {task.title}
          {!task.synced && <span className="task-offline-badge" title="Pending sync">●</span>}
          {task.groupName && <span className="task-group-badge">{task.groupName}</span>}
        </span>
        {(showStart || endDate) && (
          <div className="task-dates">
            {showStart && <time dateTime={startDate}>Start {displayDate(startDate)}</time>}
            {endDate && (
              <time className="task-deadline" dateTime={endDate}>
                {dueToday ? 'Due today' : (pastDue ? 'Past due ' : 'Due ') + displayDate(endDate)}
              </time>
            )}
          </div>
        )}
      </div>
      {children}
    </div>
  )
}
