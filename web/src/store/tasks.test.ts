import { beforeEach, describe, expect, it, vi } from 'vitest'
import { accountStorageKey } from '../lib/accountStorage'

const drive = vi.hoisted(() => ({
  loads: vi.fn(),
  saves: vi.fn(),
}))

vi.mock('../lib/googleDrive', () => {
  class DriveConflictError extends Error {}
  class DriveDataError extends Error {}
  return {
    DriveConflictError,
    DriveDataError,
    loadTasksFromDrive: drive.loads,
    saveTasksToDrive: drive.saves,
  }
})

import { mergeTasks, useTasksStore, type PendingTask } from './tasks'
import { todayLocal, useHabitsStore } from './habits'
import { taskVisibleOnDate } from './tasks'

describe('task synchronization coordinator', () => {
  beforeEach(async () => {
    localStorage.clear()
    drive.loads.mockReset()
    drive.saves.mockReset().mockResolvedValue({ id: 'file', version: '2' })
    useTasksStore.getState().clearMemory()
    useHabitsStore.getState().clearMemory()
    useTasksStore.getState().load('google:user-1')
    await useHabitsStore.getState().load('google:user-1')
  })

  it('persists standalone groups per account and merges offline duplicates with Drive', async () => {
    const store = useTasksStore.getState()
    store.createGroup('Office')
    store.createGroup('Home')
    store.load('guest:local')
    expect(useTasksStore.getState().groups.names).toEqual([])
    store.load('google:user-1')
    expect(store.hasPendingChanges()).toBe(true)
    drive.loads.mockResolvedValue({
      tasks: [], taskGroups: ['office', 'Travel'], file: { id: 'file', version: '1' },
    })
    await store.flushToDrive(async () => 'token')
    expect(drive.saves.mock.calls[0][10]).toEqual(['office', 'Travel', 'Home'])
    expect(store.hasPendingChanges()).toBe(false)
    expect(useTasksStore.getState().groups.names).toEqual(['office', 'Travel', 'Home'])
  })

  it('serializes overlapping requests and preserves an edit made in flight', async () => {
    let releaseFirst: ((value: unknown) => void) | undefined
    const firstLoad = new Promise((resolve) => {
      releaseFirst = resolve
    })
    drive.loads
      .mockReturnValueOnce(firstLoad)
      .mockResolvedValue({
        tasks: [],
        habits: [],
        duplicateFileIds: [],
        file: { id: 'file', version: '2' },
      })

    await useTasksStore.getState().addTask('First', '2026-07-28')
    const firstSync = useTasksStore.getState().flushToDrive(async () => 'token')
    const overlappingSync = useTasksStore.getState().flushToDrive(async () => 'token')

    expect(drive.loads).toHaveBeenCalledTimes(1)
    await useTasksStore.getState().addTask('Added during sync', '2026-07-28')
    releaseFirst?.({
      tasks: [],
      habits: [],
      duplicateFileIds: [],
      file: { id: 'file', version: '1' },
    })

    await Promise.all([firstSync, overlappingSync])

    expect(drive.loads).toHaveBeenCalledTimes(2)
    expect(useTasksStore.getState().tasks.map((task) => task.title)).toEqual([
      'First',
      'Added during sync',
    ])
    expect(useTasksStore.getState().tasks.every((task) => task.synced)).toBe(true)
  })

  it('keeps account data in storage when memory is cleared', async () => {
    await useTasksStore.getState().addTask('Retained', '2026-07-28')
    useTasksStore.getState().clearMemory()

    expect(useTasksStore.getState().tasks).toEqual([])
    expect(JSON.parse(localStorage.getItem(accountStorageKey('google:user-1', 'tasks')) ?? '[]'))
      .toHaveLength(1)
  })

  it('uploads and reconciles habit definitions and dated entries', async () => {
    const date = todayLocal()
    useHabitsStore.getState().addHabit({ name: 'Read', color: '#198754', startDate: date })
    const habitId = useHabitsStore.getState().habits[0].id
    useHabitsStore.getState().logCompletion(habitId, date)
    drive.loads.mockResolvedValue({
      tasks: [],
      habits: [],
      habitEntries: [],
      duplicateFileIds: [],
      file: { id: 'file', version: '1' },
    })

    await useTasksStore.getState().flushToDrive(async () => 'token')

    const uploadedHabits = drive.saves.mock.calls[0][3]
    const uploadedEntries = drive.saves.mock.calls[0][4]
    expect(uploadedHabits).toMatchObject([{ id: habitId, name: 'Read', synced: true }])
    expect(uploadedEntries).toMatchObject([{
      habitId,
      date,
      state: 'completed',
      synced: true,
    }])
    expect(useHabitsStore.getState().habits.every((habit) => habit.synced)).toBe(true)
    expect(useHabitsStore.getState().entries.every((entry) => entry.synced)).toBe(true)
  })

  it('allows a newer task version to clear an optional field', () => {
    const completed: PendingTask = {
      id: 'task',
      title: 'Task',
      startDate: '2026-07-28',
      createdAt: '2026-07-28T00:00:00.000Z',
      updatedAt: '2026-07-28T01:00:00.000Z',
      completedDate: '2026-07-28',
      synced: true,
    }
    const uncompleted: PendingTask = {
      ...completed,
      completedDate: undefined,
      updatedAt: '2026-07-28T02:00:00.000Z',
      synced: false,
    }

    expect(mergeTasks([uncompleted], [completed])[0].completedDate).toBeUndefined()
  })

  it('marks an in-memory mutation volatile when local persistence fails', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Quota exceeded', 'QuotaExceededError')
    })

    await useTasksStore.getState().addTask('Volatile', '2026-07-28')

    expect(useTasksStore.getState().tasks).toHaveLength(1)
    expect(useTasksStore.getState().hasVolatileChanges()).toBe(true)
    expect(useTasksStore.getState().retryPersistence()).toBe(false)
  })
})

describe('taskVisibleOnDate', () => {
  const task = (completedDate?: string): PendingTask => ({
    id: 'task-1',
    title: 'Pending task',
    startDate: '2026-07-28',
    createdAt: '2026-07-28T00:00:00.000Z',
    updatedAt: '2026-07-28T00:00:00.000Z',
    synced: true,
    ...(completedDate !== undefined ? { completedDate } : {}),
  })

  it('does not show a task before its start date', () => {
    expect(taskVisibleOnDate(task(), '2026-07-27')).toBe(false)
  })

  it('shows a pending task from its start date onward', () => {
    expect(taskVisibleOnDate(task(), '2026-07-28')).toBe(true)
    expect(taskVisibleOnDate(task(), '2026-07-29')).toBe(true)
    expect(taskVisibleOnDate(task(), '2026-07-30')).toBe(true)
  })

  it('hides a completed task after its completion date', () => {
    const completedTask = task('2026-07-29')
    expect(taskVisibleOnDate(completedTask, '2026-07-29')).toBe(true)
    expect(taskVisibleOnDate(completedTask, '2026-07-30')).toBe(false)
  })

  it('never shows a deleted task', () => {
    const deletedTask = task()
    deletedTask.isDeleted = true
    expect(taskVisibleOnDate(deletedTask, '2026-07-28')).toBe(false)
  })
})
