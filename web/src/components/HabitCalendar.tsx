import { useRef, useState } from 'react'
import { addMonths, format, getDaysInMonth, getISODay, parseISO } from 'date-fns'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { getHabitDisplayState, habitIsDueOnDate, type Habit, type HabitEntry } from '../store/habits'
import './HabitCalendar.css'

type Props = { habit: Habit, entries: HabitEntry[], today: string }

export default function HabitCalendar({ habit, entries, today }: Props) {
  const [selected, setSelected] = useState(today)
  const touch = useRef<{ clientX: number, clientY: number }>()
  const month = selected.slice(0, 7)
  const first = parseISO(month + '-01')
  const counter = habit.evaluation.type === 'counter' ? habit.evaluation : null
  const byDate = new Map(entries
    .filter(e => e.habitId === habit.id && !e.isDeleted && e.date.startsWith(month) && e.date <= today)
    .map(e => [e.date, e]))

  const days = Array.from({ length: getDaysInMonth(first) }, (_, index) => {
    const number = index + 1
    const date = month + '-' + String(number).padStart(2, '0')
    const entry = byDate.get(date)
    const state = getHabitDisplayState(habit, entry, date, today)
    const due = habitIsDueOnDate(habit, date)
    const value = counter ? Math.max(0, entry?.value ?? 0) : Number(state === 'completed')
    const status = !entry && !due ? 'Not scheduled' : state === 'inProgress' ? 'In progress' : state
    const detail = counter && entry
      ? [value, counter.unit, '· Target', entry.targetSnapshot ?? counter.target, '·', status].filter(x => x != null).join(' ')
      : status
    return { date, number, value, detail, due, state }
  })
  const peak = Math.max(...days.map(day => day.value))
  const active = days.filter(day => day.value > 0).length
  const total = days.reduce((sum, day) => sum + day.value, 0)
  const completed = days.filter(day => day.state === 'completed').length
  const missed = days.filter(day => day.due && (day.state === 'failed' ||
    (day.date < today && day.state !== 'completed' && day.state !== 'skipped'))).length
  const current = days.find(day => day.date === selected)
  const changeMonth = (next: string) => {
    if (!/^[0-9]{4}-(0[1-9]|1[0-2])$/.test(next) || next > today.slice(0, 7)) return
    setSelected(next === today.slice(0, 7) ? today : next + '-01')
  }
  const move = (offset: number) => changeMonth(format(addMonths(first, offset), 'yyyy-MM'))

  return (
    <section className="habit-calendar" aria-label="Activity history">
      <header>
        <button aria-label="Previous month" onClick={() => move(-1)}><ChevronLeft /></button>
        <label>
          {format(first, 'MMMM yyyy')}
          <input type="month" aria-label="Choose month" value={month} max={today.slice(0, 7)}
            onChange={event => changeMonth(event.target.value)} />
        </label>
        <button aria-label="Next month" disabled={month === today.slice(0, 7)} onClick={() => move(1)}><ChevronRight /></button>
      </header>
      <div className="activity-days"
        onTouchStart={event => { touch.current = event.touches[0] }}
        onTouchEnd={event => {
          const start = touch.current
          if (!start) return
          const end = event.changedTouches[0]
          const dx = end.clientX - start.clientX
          if (Math.abs(dx) > Math.max(50, Math.abs(end.clientY - start.clientY))) {
            event.preventDefault()
            move(dx < 0 ? 1 : -1)
          }
        }}>
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(name => <small key={name}>{name}</small>)}
        {days.map(({ date, number, value, detail, due }) => {
          // Scale area with count, keeping even small positive values visible.
          const size = counter && peak ? Math.max(5, 24 * Math.sqrt(value / peak)) : 0
          return (
            <button key={date} style={{ gridColumnStart: number === 1 ? getISODay(first) : undefined }}
              aria-label={date + ', ' + detail} aria-pressed={date === selected}
              aria-current={date === today ? 'date' : undefined} disabled={date > today}
              className={!due && !value ? 'unscheduled' : ''} onClick={() => setSelected(date)}>
              {counter && <span>{value > 0 && <i style={{ width: size, height: size }} />}</span>}
              <b className={!counter && value ? "completed-date" : undefined}>{number}</b>
            </button>
          )
        })}
      </div>
      <small>{counter ? 'Larger circles show higher counts this month' : 'Green circles show completed days'}</small>
      <p aria-live="polite">{format(parseISO(selected), 'MMM d')} · {current?.detail}</p>
      <footer>
        {counter ? <>
          <span>Total<strong>{total}</strong></span>
          <span>Active days<strong>{active}</strong></span>
          <span>Avg / active day<strong>{active ? +(total / active).toFixed(1) : '—'}</strong></span>
          <span>Peak<strong>{peak}</strong></span>
        </> : <>
          <span>Missed<strong>{missed}</strong></span>
          <span>Success<strong>{completed + missed ? Math.round(100 * completed / (completed + missed)) + '%' : '—'}</strong></span>
        </>}
        <span>{counter ? 'Goal met' : 'Completed'}<strong>{completed}</strong></span>
      </footer>
    </section>
  )
}
