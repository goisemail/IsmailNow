import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import type { Habit, HabitEntry } from '../store/habits'
import HabitCalendar from './HabitCalendar'

const today = '2026-03-10'
const metadata = { createdAt: today, updatedAt: today, synced: false }
const habit: Habit = {
  ...metadata, id: 'walk', name: 'Walking', color: 'green', category: '', priority: 1,
  schedule: { type: 'everyDay' }, startDate: '2026-01-01',
  evaluation: { type: 'counter', criterion: 'atLeast', target: 10 },
}
function entry(date: string, value: number): HabitEntry {
  return { ...metadata, id: date, habitId: habit.id, date, value, state: value >= 10 ? 'completed' : 'inProgress' }
}
const dot = (date: string) => screen.getByLabelText(new RegExp(date)).querySelector<HTMLElement>('b.completed-date')?.style.width

it('rescales positive counts by habit and month when new entries arrive', () => {
  const entries = [
    entry('2026-02-28', 100), entry('2026-03-01', 5), entry('2026-03-02', 0),
    { ...entry('2026-03-03', 50), isDeleted: true },
    { ...entry('2026-03-04', 200), habitId: 'other' }, entry('2026-03-11', 500),
  ]
  const { rerender } = render(<HabitCalendar habit={habit} today={today} entries={entries} />)
  expect(dot('2026-03-01')).toBe('38px')
  expect(dot('2026-03-02')).toBeUndefined()
  rerender(<HabitCalendar habit={habit} today={today} entries={[...entries, entry(today, 20)]} />)
  expect(dot('2026-03-01')).toBe('30px')
  expect(dot(today)).toBe('38px')
  fireEvent.click(screen.getByLabelText('Previous month'))
  expect(dot('2026-02-28')).toBe('38px')
  fireEvent.click(screen.getByLabelText('Previous month'))
  expect(dot('2026-01-01')).toBeUndefined()
})

it('only marks completed binary days and uses a constant size', () => {
  render(<HabitCalendar habit={{ ...habit, evaluation: { type: 'binary' } }} today={today}
    entries={[entry(today, 10), entry('2026-03-01', 20), { ...entry('2026-03-02', 1), state: 'skipped' }]} />)
  expect(screen.getByText('10', { selector: 'b' })).toHaveClass('completed-date')
  expect(screen.getByText('1', { selector: 'b' })).toHaveClass('completed-date')
  expect(screen.getByText('2', { selector: 'b' })).not.toHaveClass('completed-date')
  expect(dot(today)).toBe('')
})
