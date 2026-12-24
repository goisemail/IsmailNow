import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import Tasks from './Tasks'
import { useTasksStore } from '../store/tasks'

vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ canSync: false }) }))

const today = '2026-07-28'
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const fill = (name: RegExp, value: string) => fireEvent.change(screen.getByLabelText(name), { target: { value } })

beforeEach(() => {
  localStorage.clear()
  useTasksStore.getState().load('guest:local')
})

afterEach(() => {
  cleanup()
  useTasksStore.getState().clearMemory()
})

it('preselects local today and leaves the deadline empty', async () => {
  render(<Tasks today={today} />)
  click('Add task')
  expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '1')
  fill(/Task name/, 'Read')
  click('Next')
  expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '2')
  expect(screen.getByLabelText(/Start date/)).toHaveValue(today)
  expect(screen.getByLabelText(/End date/)).toHaveValue('')
  expect(screen.queryByText(/Leave blank to start today/)).toBeNull()
  click('Create Task')
  await screen.findByLabelText('Read pending')
  expect(useTasksStore.getState().tasks[0].startDate).toBe(today)
  expect(useTasksStore.getState().tasks[0].endDate).toBeUndefined()
})

it('keeps the draft on Back, validates dates and persists schedule edits', async () => {
  const { rerender } = render(<Tasks today={today} />)
  click('Add task')
  fill(/Task name/, 'Report')
  click('Next')
  fill(/Start date/, '2026-08-01')
  fill(/End date/, today)
  expect(screen.getByRole('alert')).toHaveTextContent('on or after')
  expect(screen.getByText('Create Task')).toBeDisabled()
  click('Back')
  click('Next')
  expect(screen.getByLabelText(/Start date/)).toHaveValue('2026-08-01')
  fill(/End date/, '2026-08-01')
  click('Create Task')
  await screen.findByText('Upcoming (1)')
  expect(screen.getByLabelText('Report pending')).toBeDisabled()
  rerender(<Tasks today="2026-08-01" />)
  expect(screen.getByText('Due today').closest('.task-row')).toHaveClass('task-due-today')
  rerender(<Tasks today="2026-08-02" />)
  expect(screen.getByText(/Past due/).closest('.task-row')).toHaveClass('task-past-due')
  click('Edit Report')
  click('Next')
  expect(screen.getByLabelText(/End date/)).toHaveValue('2026-08-01')
  fill(/End date/, '')
  fill(/Start date/, today)
  click('Save')
  await screen.findByText('Pending (1)')
  cleanup()
  useTasksStore.getState().clearMemory()
  useTasksStore.getState().load('guest:local')
  const [task] = useTasksStore.getState().tasks
  expect(task.startDate).toBe(today)
  expect(task.endDate).toBeUndefined()
})

it('stops reminders on completion and restores them when reopened', async () => {
  await useTasksStore.getState().addTask('Bills', today, today)
  render(<Tasks today={today} />)
  click('Bills pending')
  expect(screen.queryByText('Due today')).toBeNull()
  expect(screen.queryByText('Pending (1)')).toBeNull()
  click('Bills done')
  expect(screen.getByText('Due today')).toBeInTheDocument()
})
