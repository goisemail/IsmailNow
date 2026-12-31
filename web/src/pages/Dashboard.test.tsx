import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import Dashboard from './Dashboard'
import { todayLocal, useHabitsStore } from '../store/habits'
import { useTasksStore } from '../store/tasks'

afterEach(cleanup)

it('adjusts only numeric dashboard tiles and returns to pending at zero', async () => {
  const store = useHabitsStore.getState()
  await store.load('guest:local')
  store.addHabit({ name: 'Read', color: '#fff' })
  store.addHabit({ name: 'Water', color: '#fff', evaluation: { type: 'counter', criterion: 'atLeast', target: 2 } })
  const { rerender } = render(<Dashboard selectedDate={todayLocal()} setSelectedDate={() => {}} />)
  const minus = screen.getByLabelText('Decrease Water')
  const plus = screen.getByLabelText('Increase Water')
  const tile = within(minus.closest('.habit-home-row') as HTMLElement)
  expect(screen.queryByLabelText('Increase Read')).toBeNull()
  expect(minus).toBeDisabled()
  fireEvent.click(plus)
  fireEvent.click(plus)
  fireEvent.click(plus)
  expect(tile.getByText('3/2')).toBeInTheDocument()
  fireEvent.click(minus)
  expect(tile.getByText('completed')).toBeInTheDocument()
  fireEvent.click(minus)
  expect(tile.getByText('inProgress')).toBeInTheDocument()
  fireEvent.click(minus)
  expect(tile.getByText('pending')).toBeInTheDocument()
  expect(minus).toBeDisabled()
  fireEvent.click(plus)
  expect(tile.getByText('1/2')).toBeInTheDocument()
  rerender(<Dashboard selectedDate="2099-01-01" setSelectedDate={() => {}} />)
  expect(screen.getByLabelText('Increase Water')).toBeDisabled()
})

it('respects the selected start date and uses the local day for reminders', async () => {
  const store = useTasksStore.getState()
  store.load('guest:dashboard')
  await store.addTask('Report', '2026-08-01', '2026-08-02')
  const dashboard = (selectedDate: string, today: string) => (
    <Dashboard selectedDate={selectedDate} today={today} setSelectedDate={() => {}} />
  )
  const { rerender } = render(dashboard('2026-07-31', '2026-07-31'))
  expect(screen.queryByLabelText('Report pending')).toBeNull()
  rerender(dashboard('2026-08-02', '2026-07-31'))
  expect(screen.getByLabelText('Report pending')).toBeDisabled()
  expect(screen.queryByText('Due today')).toBeNull()
  rerender(dashboard('2026-08-02', '2026-08-02'))
  expect(screen.getByText('Due today')).toBeInTheDocument()
  expect(screen.getByText('Today (1)')).toBeInTheDocument()
  expect(screen.queryByText(/Overdue/)).toBeNull()
  fireEvent.click(screen.getByLabelText('Report pending'))
  expect(screen.queryByText('Due today')).toBeNull()
})
