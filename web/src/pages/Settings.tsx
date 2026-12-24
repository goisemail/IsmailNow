import { useEffect, useState } from 'react'
import { useHabitsStore } from '../store/habits'
import { useTasksStore } from '../store/tasks'
import { useSettingsStore } from '../store/settings'
import { useAuth } from '../contexts/AuthContext'
import { Trash2 } from 'lucide-react'
import { listDriveBackups, type DriveBackup } from '../lib/googleDrive'
import './Settings.css'
import { buildBackupJson } from '../lib/backup'

export default function Settings() {
  const allHabits = useHabitsStore((state) => state.habits)
  const habitEntries = useHabitsStore((state) => state.entries)
  const habits = allHabits.filter((habit) => !habit.isDeleted)
  const deleteHabit = useHabitsStore((state) => state.deleteHabit)
  const tasks = useTasksStore((state) => state.tasks)
  const deleteTask = useTasksStore((state) => state.deleteTask)
  const restoreBackup = useTasksStore((state) => state.restoreBackup)
  const { canSync, getAccessToken, hasUsableAccessToken, reauthRequired } = useAuth()
  const defaultPlannerView = useSettingsStore((state) => state.defaultPlannerView)
  const setDefaultPlannerView = useSettingsStore((state) => state.setDefaultPlannerView)

  const [confirmDelete, setConfirmDelete] = useState<string | null>(null)
  const [backups, setBackups] = useState<DriveBackup[]>([])
  const [backupError, setBackupError] = useState<string | null>(null)
  const [restoring, setRestoring] = useState<string | null>(null)

  useEffect(() => {
    if (!canSync || reauthRequired || !hasUsableAccessToken()) return
    listDriveBackups(getAccessToken)
      .then(setBackups)
      .catch(() => setBackupError('Backup history could not be loaded.'))
  }, [canSync, getAccessToken, hasUsableAccessToken, reauthRequired])

  const handleExport = () => {
    const json = buildBackupJson(allHabits, habitEntries, tasks, new Date(), useTasksStore.getState().groups.names)
    const blob = new Blob([json], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `habbitnow-backup-${new Date().toISOString().split('T')[0]}.json`
    link.click()
    URL.revokeObjectURL(url)
  }

  const handleRestore = async (backup: DriveBackup) => {
    if (!window.confirm(`Restore ${new Date(backup.createdTime).toLocaleString()}? A safety snapshot will be created first.`)) return
    setRestoring(backup.id)
    setBackupError(null)
    try {
      await restoreBackup(getAccessToken, backup.id)
    } catch {
      setBackupError('Backup restore failed. Your current data was not cleared.')
    } finally {
      setRestoring(null)
    }
  }

  const visibleTasks = tasks.filter((t) => !t.isDeleted)

  return (
    <div className="settings-page container py-4">
      <h1 className="h3 mb-4">Settings</h1>

      {/* Manage Settings */}
      <div className="card mb-4">
        <div className="card-header bg-light">
          <h5 className="mb-0">Planner Settings</h5>
        </div>
        <div className="card-body">
          <div className="mb-3">
            <label className="form-label">Default Planner View</label>
            <select
              className="form-select"
              value={defaultPlannerView}
              onChange={(e) => setDefaultPlannerView(e.target.value as 'day' | 'week' | 'month')}
            >
              <option value="day">Day</option>
              <option value="week">Week</option>
              <option value="month">Month</option>
            </select>
          </div>
        </div>
      </div>

      {/* Data Management */}
      <div className="card mb-4">
        <div className="card-header bg-light">
          <h5 className="mb-0">Data Management</h5>
        </div>
        <div className="card-body">
          <button className="btn btn-primary mb-3" onClick={handleExport} data-testid="exportBtn">
            📥 Export Data as JSON
          </button>
          <p className="text-muted small">
            Download all your habits and tasks as a backup
          </p>
          {canSync && (
            <div className="mt-3">
              <h6>Drive recovery history</h6>
              {backupError && <div className="alert alert-warning py-2">{backupError}</div>}
              {backups.length === 0 ? (
                <p className="text-muted small mb-0">No recovery snapshots yet.</p>
              ) : (
                <div className="list-group">
                  {backups.map((backup) => (
                    <div key={backup.id} className="list-group-item d-flex justify-content-between align-items-center">
                      <span>{new Date(backup.createdTime).toLocaleString()}</span>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-primary"
                        disabled={restoring !== null}
                        onClick={() => handleRestore(backup)}
                      >
                        {restoring === backup.id ? 'Restoring...' : 'Restore'}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Manage Habits */}
      <div className="card mb-4">
        <div className="card-header bg-light">
          <h5 className="mb-0">Manage Habits ({habits.length})</h5>
        </div>
        <div className="card-body">
          {habits.length === 0 ? (
            <p className="text-muted">No habits to manage</p>
          ) : (
            <div className="list-group">
              {habits.map((habit) => (
                <div key={habit.id} className="list-group-item d-flex justify-content-between align-items-center">
                  <span>{habit.name}</span>
                  <button
                    className="btn btn-sm btn-danger"
                    onClick={() =>
                      confirmDelete === habit.id
                        ? (deleteHabit(habit.id), setConfirmDelete(null))
                        : setConfirmDelete(habit.id)
                    }
                    data-testid={`delete-habit-${habit.id}`}
                  >
                    {confirmDelete === habit.id ? '🗑️ Confirm' : <Trash2 size={16} />}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Manage Tasks */}
      <div className="card mb-4">
        <div className="card-header bg-light">
          <h5 className="mb-0">Manage Tasks ({visibleTasks.length})</h5>
        </div>
        <div className="card-body">
          {visibleTasks.length === 0 ? (
            <p className="text-muted">No tasks to manage</p>
          ) : (
            <div className="list-group">
              {visibleTasks.map((task) => (
                <div key={task.id} className="list-group-item d-flex justify-content-between align-items-center">
                  <span>{task.title}</span>
                  <button
                    className="btn btn-sm btn-danger"
                    onClick={() =>
                      confirmDelete === task.id
                        ? (deleteTask(task.id, canSync ? getAccessToken : null), setConfirmDelete(null))
                        : setConfirmDelete(task.id)
                    }
                    data-testid={`delete-task-${task.id}`}
                  >
                    {confirmDelete === task.id ? '🗑️ Confirm' : <Trash2 size={16} />}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>



    </div>
  )
}
