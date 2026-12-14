import { fireEvent, render, screen, within } from '@testing-library/react'
import { expect, it } from 'vitest'
import Dashboard from './Dashboard'
import { todayLocal, useHabitsStore } from '../store/habits'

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
