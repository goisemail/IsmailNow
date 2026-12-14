import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { expect, it } from 'vitest'
import { useHabitsStore } from '../store/habits'
import Habits from './Habits'

it('adjusts counts by click and keyboard without opening habit details', async () => {
  const user = userEvent.setup()
  const store = useHabitsStore.getState()
  await store.load('guest:local')
  store.addHabit({ name: 'Read', color: '#fff' })
  store.addHabit({ name: 'Water', color: '#fff', evaluation: { type: 'counter', criterion: 'atLeast', target: 2 } })
  render(<MemoryRouter><Routes>
    <Route path="/" element={<Habits />} />
    <Route path="/habit/:id" element={<div>Details</div>} />
  </Routes></MemoryRouter>)
  expect(screen.queryByLabelText('Increase Read')).toBeNull()
  const minus = screen.getByLabelText('Decrease Water')
  expect(minus).toBeDisabled()
  await user.click(screen.getByLabelText('Increase Water'))
  await user.keyboard('{Enter}')
  expect(screen.getByText('2', { selector: '.habit-counter' })).toHaveTextContent('2/2')
  await user.click(minus)
  await user.keyboard(' ')
  expect(screen.getByLabelText('Decrease Water')).toBeDisabled()
  await user.click(screen.getByText('Water'))
  expect(screen.getByText('Details')).toBeInTheDocument()
})
