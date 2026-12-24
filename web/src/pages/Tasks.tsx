import { groupKey } from '../lib/taskGroups'
import { taskSections } from '../utils/taskSections'
import { useEffect, useRef, useState } from 'react'
import { useTasksStore, PendingTask } from '../store/tasks'
import { useAuth } from '../contexts/AuthContext'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import TaskTile from '../components/TaskTile'
import TaskWizard from '../components/TaskWizard'
import './Tasks.css'

export default function Tasks({ today }: { today: string }) {
  const tasks = useTasksStore((state) => state.tasks)
  const groups = useTasksStore(state => state.groups.names)
  const addTask = useTasksStore((state) => state.addTask)
  const updateTask = useTasksStore((state) => state.updateTask)
  const markComplete = useTasksStore((state) => state.markComplete)
  const unmarkComplete = useTasksStore((state) => state.unmarkComplete)
  const deleteTask = useTasksStore((state) => state.deleteTask)
  const { canSync, getAccessToken } = useAuth()

  const [filter, setFilter] = useState('all')
  const selectedGroup = groups.find(name => 'group:' + groupKey(name) === filter)
  const showAll = filter !== 'ungrouped' && !selectedGroup
  const [taskWizardOpen, setTaskWizardOpen] = useState(false)
  const [editingTask, setEditingTask] = useState<PendingTask | null>(null)
  const [visibleCompletedCount, setVisibleCompletedCount] = useState(3)
  const previousCompletedCount = useRef(0)

  const handleToggle = (task: PendingTask) => {
    if (task.completedDate) {
      unmarkComplete(task.id)
    } else {
      markComplete(task.id, today)
    }
  }

  const filtered = tasks.filter(task => !task.isDeleted && (
    showAll || groupKey(task.groupName ?? '') === groupKey(selectedGroup ?? '')
  ))
  const active = filtered.filter(task => !task.completedDate)
  const upcoming = active.filter(task => task.startDate > today)
    .sort((a, b) => a.startDate.localeCompare(b.startDate))
  const completed = filtered
    .filter(task => !!task.completedDate)
    .sort((a, b) => {
      const completedDateOrder = (b.completedDate ?? '').localeCompare(a.completedDate ?? '')
      return completedDateOrder || b.createdAt.localeCompare(a.createdAt)
    })
  const completedToShow = completed.slice(0, visibleCompletedCount)
  const hasMoreCompleted = visibleCompletedCount < completed.length

  useEffect(() => {
    if (completed.length > previousCompletedCount.current) {
      setVisibleCompletedCount(3)
    }
    previousCompletedCount.current = completed.length
  }, [completed.length])

  const handleOpenAddTask = () => {
    setEditingTask(null)
    setTaskWizardOpen(true)
  }

  const handleOpenEditTask = (task: PendingTask) => {
    setEditingTask(task)
    setTaskWizardOpen(true)
  }

  const handleCloseTaskWizard = () => {
    setTaskWizardOpen(false)
    setEditingTask(null)
  }

  const handleSaveTask = async (taskName: string, startDate: string, endDate?: string, groupName?: string) => {
    if (editingTask) {
      updateTask(editingTask.id, taskName, startDate, endDate, groupName)
      return
    }

    await addTask(taskName, startDate, endDate, groupName)
  }

  return (
    <div className="tasks-page container-lg py-4">
      <div className="d-flex justify-content-between align-items-center mb-4">
        <h1 className="h3 mb-0">Tasks</h1>
        <label className="task-group-filter">
          Group
          <select
            value={showAll ? 'all' : filter}
            onChange={event => {
              setFilter(event.target.value)
              setVisibleCompletedCount(3)
            }}
          >
            <option value="all">All</option>
            <option value="ungrouped">Default (No group)</option>
            {groups.map(name => (
              <option key={name} value={'group:' + groupKey(name)}>{name}</option>
            ))}
          </select>
        </label>
      </div>

      {filtered.length === 0 ? (
        <div className="alert alert-info">
          {showAll
            ? <>No tasks yet. Tap <strong>Add Task</strong> to create your first one!</>
            : 'No tasks in this group. Select another group or All to view more tasks.'}
        </div>
      ) : (
        <>
          {[
            ...taskSections(active, today, today),
            { label: 'Upcoming', items: upcoming },
          ].map(({ label, items }) => items.length > 0 && (
            <section key={label} className="mb-4">
              <h2 className="h6 task-section-heading mb-2">{label} ({items.length})</h2>
              <div className="task-list">
                {items.map((task) => (
                  <TaskRow
                    key={task.id}
                    task={task}
                    today={today}
                    onToggle={() => handleToggle(task)}
                    onEdit={() => handleOpenEditTask(task)}
                    onDelete={() => deleteTask(task.id, canSync ? getAccessToken : null)}
                  />
                ))}
              </div>
            </section>
          ))}

          {completed.length > 0 && (
            <section>
              <h2 className="h6 task-section-heading mb-2">Completed ({completed.length})</h2>
              <div className="task-list">
                {completedToShow.map((task) => (
                  <TaskRow
                    key={task.id}
                    task={task}
                    today={today}
                    onToggle={() => handleToggle(task)}
                    onEdit={() => handleOpenEditTask(task)}
                    onDelete={() => deleteTask(task.id, canSync ? getAccessToken : null)}
                  />
                ))}
              </div>
              <div className="completed-more-wrap">
                <button
                  type="button"
                  className="completed-more-btn"
                  onClick={() => setVisibleCompletedCount((prev) => prev + 3)}
                  disabled={!hasMoreCompleted}
                  aria-label="Show more completed tasks"
                >
                  <span className="completed-more-icon" aria-hidden="true" />
                </button>
              </div>
            </section>
          )}
        </>
      )}

      <button
        className="fab"
        type="button"
        onClick={handleOpenAddTask}
        aria-label="Add task"
        data-testid="add-task-fab"
      >
        <Plus size={34} />
      </button>

      {taskWizardOpen && (
        <TaskWizard
          today={today}
          task={editingTask}
          initialGroup={selectedGroup}
          onClose={handleCloseTaskWizard}
          onSave={handleSaveTask}
        />
      )}
    </div>
  )
}

interface TaskRowProps {
  task: PendingTask
  today: string
  onToggle: () => void
  onEdit: () => void
  onDelete: () => void
}

function TaskRow({ task, today, onToggle, onEdit, onDelete }: TaskRowProps) {
  const isDone = !!task.completedDate

  return (
    <TaskTile task={task} today={today} completed={isDone} showStart testId={`task-row-${task.id}`}>
      <button
        className={'task-toggle' + (isDone ? ' done' : '')}
        type="button"
        disabled={!isDone && task.startDate > today}
        onClick={onToggle}
        aria-label={task.title + (isDone ? ' done' : ' pending')}
      >
        {isDone && '✓'}
      </button>
      <button
        className="task-edit-btn"
        type="button"
        onClick={(e) => {
          e.stopPropagation()
          onEdit()
        }}
        title="Edit"
        aria-label={`Edit ${task.title}`}
        data-testid={`task-edit-${task.id}`}
      >
        <Pencil size={14} />
      </button>
      <button
        className="task-delete-btn"
        type="button"
        onClick={(e) => {
          e.stopPropagation()
          onDelete()
        }}
        title="Delete"
        data-testid={`task-delete-${task.id}`}
      >
        <Trash2 size={14} />
      </button>
    </TaskTile>
  )
}
