import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useTasksStore } from '../store/tasks'
import Dashboard from './Dashboard'
import Tasks from './Tasks'

vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ canSync: false }) }))

const today = '2026-08-01'
const dashboard = (date: string) => (
  <Dashboard today={today} selectedDate={date} setSelectedDate={() => {}} />
)

beforeEach(() => {
  localStorage.clear()
  const store = useTasksStore.getState()
  store.load('guest:local')
  const tasks = [
    ['Oldest', '2026-07-29'],
    ['First', today],
    ['Yesterday', '2026-07-31'],
    ['Tomorrow', '2026-08-02'],
    ['Newest', today],
    ['Earlier', '2026-07-30'],
  ].map(([title, startDate], index) => ({
    title, startDate, id: title, synced: true,
    createdAt: today + 'T12:00:0' + index + 'Z',
    updatedAt: today + 'T12:00:0' + index + 'Z',
    endDate: '2026-09-01',
  }))
  useTasksStore.setState({ tasks })
})

afterEach(() => {
  cleanup()
  useTasksStore.getState().clearMemory()
})

it.each(['Dashboard', 'Tasks'])('orders open tasks by start date on %s and updates after completion', page => {
  const home = page === 'Dashboard'
  const { container } = render(home ? dashboard(today) : <Tasks today={today} />)
  const labels = () => Array.from(container.querySelectorAll('.task-toggle'), button => button.getAttribute('aria-label'))
  expect(labels()).toEqual([
    'Newest pending', 'First pending', 'Yesterday pending', 'Earlier pending', 'Oldest pending',
    ...(home ? [] : ['Tomorrow pending']),
  ])
  expect(screen.getByText('Today (2)')).toBeInTheDocument()
  expect(screen.getByText('Overdue (3)')).toBeInTheDocument()
  if (!home) expect(screen.getByText('Upcoming (1)')).toBeInTheDocument()
  fireEvent.click(screen.getByLabelText('Yesterday pending'))
  expect(screen.getByText('Overdue (2)')).toBeInTheDocument()
  expect(screen.getByText('Completed (1)')).toBeInTheDocument()
  if (home) expect(screen.getByText('1 of 5 completed')).toBeInTheDocument()
  fireEvent.click(screen.getByLabelText('Yesterday done'))
  expect(labels()[2]).toBe('Yesterday pending')
})

it('uses the selected Dashboard day for the heading and historical visibility', async () => {
  await useTasksStore.getState().markComplete('Oldest', today)
  const date = '2026-07-31'
  render(dashboard(date))
  expect(screen.queryByText(/^Today/)).toBeNull()
  expect(screen.getByText(/2026.*\(1\)/)).toBeInTheDocument()
  expect(screen.getByText('Overdue (2)')).toBeInTheDocument()
  expect(screen.getByLabelText('Oldest pending')).toBeInTheDocument()
  expect(screen.queryByLabelText('Newest pending')).toBeNull()
})
