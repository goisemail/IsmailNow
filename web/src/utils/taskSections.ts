import type { PendingTask } from '../store/tasks'

const lastActiveDate = (task: PendingTask) => task.endDate || task.startDate

export function taskSections(tasks: PendingTask[], date: string, today: string) {
  const label = date === today ? 'Today' : new Date(date + 'T00:00:00').toLocaleDateString(
    undefined, { day: 'numeric', month: 'short', year: 'numeric' },
  )
  const newestFirst = (a: PendingTask, b: PendingTask) => b.createdAt.localeCompare(a.createdAt)
  return [
    {
      label,
      items: tasks.filter(task => task.startDate <= date && date <= lastActiveDate(task))
        .sort(newestFirst),
    },
    {
      label: 'Overdue',
      items: tasks.filter(task => lastActiveDate(task) < date)
        .sort((a, b) => b.startDate.localeCompare(a.startDate) || newestFirst(a, b)),
    },
  ]
}
