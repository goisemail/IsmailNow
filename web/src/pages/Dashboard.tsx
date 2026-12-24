import { taskSections } from '../utils/taskSections'
import HabitStepper from '../components/HabitStepper'
import { useState, type Dispatch, type SetStateAction } from 'react'
import {
  getHabitDisplayState,
  getHabitEntry,
  habitIsDueOnDate,
  nextBinaryHabitState,
  todayLocal,
  useHabitsStore,
  type Habit,
  type HabitDisplayState,
  type HabitEntry,
} from '../store/habits'
import { useTasksStore, taskVisibleOnDate } from '../store/tasks'
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import './Dashboard.css'
import QuickAddSheet from '../components/QuickAddSheet'
import HabitWizard from '../components/HabitWizard'
import TaskWizard from '../components/TaskWizard'
import HabitStateControl from '../components/HabitStateControl'
import TaskTile from '../components/TaskTile'

interface WeekDay {
  key: string
  weekday: string
  dateLabel: string
}

interface DashboardProps {
  today?: string
  selectedDate: string
  setSelectedDate: Dispatch<SetStateAction<string>>
}

interface WeekNavigatorProps {
  selectedDate: string
  setSelectedDate: Dispatch<SetStateAction<string>>
  weekOffset: number
  setWeekOffset: Dispatch<SetStateAction<number>>
}

function getWeekDays(weekOffset: number): WeekDay[] {
  const todayKey = todayLocal()
  const [yr, mo, dy] = todayKey.split('-').map(Number)
  const todayMs = Date.UTC(yr, mo - 1, dy)
  const dow = new Date(todayMs).getUTCDay()
  const sundayMs = todayMs - dow * 86400000 + weekOffset * 7 * 86400000
  return Array.from({ length: 7 }, (_, i) => {
    const ms = sundayMs + i * 86400000
    const d = new Date(ms)
    const key = d.toISOString().slice(0, 10)
    const display = new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())
    const weekday = display.toLocaleDateString('en-US', { weekday: 'short' })
    const dateLabel = display.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
    return { key, weekday, dateLabel }
  })
}

export function DashboardWeekNavigator({
  selectedDate,
  setSelectedDate,
  weekOffset,
  setWeekOffset,
}: WeekNavigatorProps) {
  const weekDays = getWeekDays(weekOffset)

  return (
    <div className="week-row-wrapper">
      <div className="week-row">
        <button
          className="week-nav-btn"
          onClick={() => setWeekOffset((w) => w - 1)}
          aria-label="Previous week"
        >
          <ChevronLeft size={20} />
        </button>

        <div className="week-days-scroll">
          {weekDays.map((d) => (
            <button
              key={d.key}
              className={'week-day-chip' + (selectedDate === d.key ? ' active' : '')}
              onClick={() => setSelectedDate(d.key)}
            >
              <div className="week-day-label">{d.weekday}</div>
              <div className="week-date-text">{d.dateLabel}</div>
            </button>
          ))}
        </div>

        <button
          className="week-nav-btn"
          onClick={() => setWeekOffset((w) => w + 1)}
          aria-label="Next week"
        >
          <ChevronRight size={20} />
        </button>
      </div>
    </div>
  )
}

export default function Dashboard({ selectedDate, today = todayLocal() }: DashboardProps) {
  const storedHabits = useHabitsStore((state) => state.habits)
  const entries = useHabitsStore((state) => state.entries)
  const habits = storedHabits.filter((habit) => habitIsDueOnDate(habit, selectedDate))
  const pendingHabitIds = new Set(entries.filter((entry) => !entry.synced).map((entry) => entry.habitId))
  const logCompletion = useHabitsStore((state) => state.logCompletion)
  const setEntryState = useHabitsStore((state) => state.setEntryState)
  const addHabit = useHabitsStore((state) => state.addHabit)

  const tasks = useTasksStore((state) => state.tasks)
  const loading = useTasksStore((state) => state.loading)
  const addTask = useTasksStore((state) => state.addTask)
  const markComplete = useTasksStore((state) => state.markComplete)
  const unmarkComplete = useTasksStore((state) => state.unmarkComplete)

  const [quickAddOpen, setQuickAddOpen] = useState(false)
  const [taskWizardOpen, setTaskWizardOpen] = useState(false)
  const [habitWizardOpen, setHabitWizardOpen] = useState(false)

  const handleQuickAddHabit = () => {
    setQuickAddOpen(false)
    setHabitWizardOpen(true)
  }

  const handleQuickAddTask = () => {
    setQuickAddOpen(false)
    setTaskWizardOpen(true)
  }

  const handleQuickAddPriority = () => {
    setQuickAddOpen(false)
    setTaskWizardOpen(true)
  }

  const handleSaveTask = async (taskName: string, startDate: string, endDate?: string, groupName?: string) => {
    await addTask(taskName, startDate, endDate, groupName)
  }

  const handleToggle = (taskId: string, isCompleted: boolean) => {
    if (isCompleted) {
      unmarkComplete(taskId)
    } else {
      markComplete(taskId, selectedDate)
    }
  }

  // Apply the date-range visibility rule
  const tasksForDate = tasks.filter((t) => taskVisibleOnDate(t, selectedDate))
  const pending = tasksForDate.filter(task => task.completedDate !== selectedDate)
  const completedTasks = tasksForDate.filter((t) => t.completedDate === selectedDate)

  return (
    <div className="dashboard container-lg py-4">
      {/* Habits Section */}
      <div className="mb-4">
        <h2 className="h5 mb-3">Habits</h2>
        {habits.length === 0 ? (
          <div className="alert alert-info">
            No habits yet. Start by creating one!
          </div>
        ) : (
          <div className="habit-list">
            {habits.map((habit) => {
              const entry = getHabitEntry(entries, habit.id, selectedDate)
              const displayState = getHabitDisplayState(habit, entry, selectedDate)
              return (
                <HabitCard
                  key={habit.id}
                  habit={habit}
                  entry={entry}
                  pendingSync={!habit.synced || pendingHabitIds.has(habit.id)}
                  displayState={displayState}
                  locked={selectedDate > todayLocal()}
                  onDecrease={() => logCompletion(habit.id, selectedDate, -1)}
                  onAdvance={() => {
                    if (habit.evaluation.type === 'counter') logCompletion(habit.id, selectedDate)
                    else setEntryState(habit.id, selectedDate, nextBinaryHabitState(displayState))
                  }}
                />
              )
            })}
          </div>
        )}
      </div>

      {/* Tasks Section */}
      <div className="mb-4">
        <div className="d-flex justify-content-between align-items-center mb-3">
          <h2 className="h5 mb-0">Tasks</h2>
          {loading && <span className="spinner-border spinner-border-sm text-secondary" role="status" />}
        </div>

        {tasksForDate.length === 0 ? (
          <div className="task-section-heading">No tasks for this date</div>
        ) : (
          [
            ...taskSections(pending, selectedDate, today),
            { label: 'Completed', items: completedTasks },
          ].map(({ label, items }) => items.length > 0 && (
            <section key={label} className="mb-3">
              <h3 className="h6 task-section-heading mb-2">{label} ({items.length})</h3>
              <div className="task-list">
                {items.map((task) => {
                  const isCompleted = task.completedDate === selectedDate
                  return (
                    <TaskTile key={task.id} task={task} today={today}
                      showStart={!isCompleted && task.startDate < selectedDate}
                      completed={isCompleted} testId={'task-' + task.id}>
                      <button
                        className={'task-toggle' + (isCompleted ? ' done' : '')}
                        disabled={!isCompleted && task.startDate > today}
                        onClick={() => handleToggle(task.id, isCompleted)}
                        aria-label={task.title + (isCompleted ? ' done' : ' pending')}
                      >
                        {isCompleted && '✓'}
                      </button>
                    </TaskTile>
                  )
                })}
              </div>
            </section>
          ))
        )}

        <div className="mt-2 small task-section-heading">
          {completedTasks.length} of {tasksForDate.length} completed
        </div>
      </div>

      {/* FAB */}
      <button
        className="fab"
        onClick={() => setQuickAddOpen(true)}
        aria-label="Quick add"
        data-testid="fab"
      >
        <Plus size={34} />
      </button>

      <QuickAddSheet
        open={quickAddOpen}
        onClose={() => setQuickAddOpen(false)}
        onSelectHabit={handleQuickAddHabit}
        onSelectTask={handleQuickAddTask}
        onSelectPriority={handleQuickAddPriority}
      />

      {taskWizardOpen && (
        <TaskWizard
          today={today}
          onClose={() => setTaskWizardOpen(false)}
          onSave={handleSaveTask}
        />
      )}
      <HabitWizard
        open={habitWizardOpen}
        onClose={() => setHabitWizardOpen(false)}
        onSave={(draft) => {
          addHabit(draft)
        }}
      />
    </div>
  )
}

// ─── HabitCard ────────────────────────────────────────────────────────────────

interface HabitCardProps {
  habit: Habit
  entry?: HabitEntry
  pendingSync: boolean
  displayState: HabitDisplayState
  locked: boolean
  onDecrease: () => void
  onAdvance: () => void
}

function HabitCard({ habit, entry, pendingSync, displayState, locked, onDecrease, onAdvance }: HabitCardProps) {
  const target = habit.evaluation.type === 'binary' ? 1 : habit.evaluation.target
  const count = entry?.value ?? 0
  return (
    <div className="habit-home-row" data-testid={'habitCard-' + habit.id}>
      <span className="habit-color-bar" style={{ backgroundColor: habit.color }} aria-hidden="true" />
      <div className="habit-home-copy">
        <span className="habit-item-title">
          {habit.name}
          {pendingSync && <span className="task-offline-badge" title="Pending sync">●</span>}
        </span>
        <span className="habit-home-meta">
          {habit.evaluation.type === 'counter' && (
            <HabitStepper name={habit.name} count={count} locked={locked}
              onDecrease={onDecrease} onIncrease={onAdvance} />
          )}
          <strong aria-live="polite">{count}/{target}</strong>
          <span className="habit-home-status">{displayState}</span>
        </span>
      </div>
      <HabitStateControl
        state={displayState}
        onClick={onAdvance}
        disabled={locked}
        label={locked ? 'Future habits are locked' : `Set state for ${habit.name}`}
        testId={'habitLog-' + habit.id}
      />
    </div>
  )
}
