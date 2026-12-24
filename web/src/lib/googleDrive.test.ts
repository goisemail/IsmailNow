import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  clearDriveCache,
  DriveConflictError,
  DriveDataError,
  DriveAuthorizationError,
  getOrCreateDriveFile,
  loadTasksFromDrive,
  parseTasksDocument,
  parseSyncDocument,
  saveTasksToDrive,
  type TokenProvider,
} from './googleDrive'
import type { PendingTask } from '../store/tasks'
import type { Habit, HabitEntry } from '../store/habits'
import type { PendingPlan } from '../store/plans'

const getToken: TokenProvider = vi.fn(async () => 'token')

function jsonResponse(body: unknown, status = 200, headers?: HeadersInit): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  })
}

describe('Drive document parsing', () => {
  it('accepts a valid empty legacy document', () => {
    expect(parseTasksDocument('[]')).toEqual([])
  })

  it.each(['', 'not json', '{}', '{"schemaVersion":99,"tasks":[]}'])(
    'rejects corrupt or unsupported content: %s',
    (content) => {
      expect(() => parseTasksDocument(content)).toThrow(DriveDataError)
    },
  )

  it('does not silently drop malformed tasks', () => {
    const content = JSON.stringify([
      {
        id: 'valid',
        title: 'Valid',
        startDate: '2026-07-28',
        createdAt: '2026-07-28T00:00:00.000Z',
        updatedAt: '2026-07-28T00:00:00.000Z',
      },
      { id: 'broken' },
    ])

    expect(() => parseTasksDocument(content)).toThrow('Task 2 has no title')
  })

  it('round-trips a versioned task and habit document', () => {
    const parsed = parseSyncDocument(JSON.stringify({
      schemaVersion: 2,
      updatedAt: '2026-07-29T00:00:00.000Z',
      tasks: [],
      habits: [{
        id: 'habit-1',
        name: 'Read',
        color: '#fff',
        progress: 0.5,
        streak: 3,
        createdAt: '2026-07-28T00:00:00.000Z',
        updatedAt: '2026-07-29T00:00:00.000Z',
      }],
    }))

    expect(parsed.habits).toMatchObject([{ id: 'habit-1', name: 'Read', synced: true }])
    expect(parsed.habitEntries).toEqual([])
    expect(parsed.plans).toEqual([])
  })

  it('round-trips a repeating plan with all fields', () => {
    const parsed = parseSyncDocument(JSON.stringify({
      schemaVersion: 4,
      updatedAt: '2026-07-29T00:00:00.000Z',
      tasks: [],
      habits: [],
      habitEntries: [],
      plans: [{
        id: 'plan-1',
        title: 'Deep work',
        startDate: '2026-07-28',
        startTime: '09:00',
        endTime: '11:00',
        endDate: '2026-08-04',
        isRepeating: true,
        repeatDays: [0, 6],
        linkedTaskId: 'task-9',
        linkedHabitId: null,
        createdAt: '2026-07-28T00:00:00.000Z',
        updatedAt: '2026-07-28T00:00:00.000Z',
      }],
    }))

    expect(parsed.plans).toMatchObject([{
      id: 'plan-1',
      title: 'Deep work',
      startDate: '2026-07-28',
      startTime: '09:00',
      endTime: '11:00',
      endDate: '2026-08-04',
      isRepeating: true,
      repeatDays: [0, 6],
      linkedTaskId: 'task-9',
      linkedHabitId: null,
      synced: true,
    }])
  })

  it('does not silently drop malformed plans', () => {
    const content = JSON.stringify({
      schemaVersion: 4,
      tasks: [],
      habits: [],
      habitEntries: [],
      plans: [{ id: 'broken', title: 'No times' }],
    })

    expect(() => parseSyncDocument(content)).toThrow(DriveDataError)
  })
})

describe('Drive repository', () => {
  beforeEach(() => {
    clearDriveCache()
    vi.stubGlobal('fetch', vi.fn())
  })

  it('creates metadata and uploads media without FormData', async () => {
    const fetchMock = vi.mocked(fetch)
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ files: [] }))
      .mockResolvedValueOnce(jsonResponse({ id: 'file-1', version: '1' }))
      .mockResolvedValueOnce(jsonResponse({ id: 'file-1', version: '2', size: '2' }))
      .mockResolvedValueOnce(jsonResponse({
        id: 'file-1',
        version: '3',
        size: '2',
        appProperties: { initialization: 'ready' },
      }))

    const file = await getOrCreateDriveFile(getToken)

    expect(file.id).toBe('file-1')
    expect(fetchMock).toHaveBeenCalledTimes(4)
    expect(fetchMock.mock.calls[1][0]).toContain('/drive/v3/files?fields=')
    expect(fetchMock.mock.calls[1][1]).toMatchObject({ method: 'POST' })
    expect(fetchMock.mock.calls[2][0]).toContain('uploadType=media')
    expect(fetchMock.mock.calls[2][1]).toMatchObject({ method: 'PATCH' })
    expect(JSON.parse(String(fetchMock.mock.calls[2][1]?.body))).toMatchObject({
      schemaVersion: 4,
      tasks: [],
      habits: [],
      habitEntries: [],
      plans: [],
    })
    expect(fetchMock.mock.calls[1][1]?.body).not.toBeInstanceOf(FormData)
  })

  it('blocks synchronization when remote JSON is corrupt', async () => {
    const fetchMock = vi.mocked(fetch)
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ files: [{ id: 'file-1', version: '1' }] }))
      .mockResolvedValueOnce(new Response('{broken', { status: 200 }))

    await expect(loadTasksFromDrive(getToken)).rejects.toBeInstanceOf(DriveDataError)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(fetchMock.mock.calls.every(([, init]) => init?.method !== 'PATCH')).toBe(true)
  })

  it('detects a version change before uploading', async () => {
    const fetchMock = vi.mocked(fetch)
    fetchMock.mockResolvedValueOnce(jsonResponse({ id: 'file-1', version: '2' }))

    await expect(saveTasksToDrive(getToken, [], { id: 'file-1', version: '1' }))
      .rejects.toBeInstanceOf(DriveConflictError)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('retries one unauthorized Drive request with a fresh token', async () => {
    const provider = vi.fn(async (forceRefresh = false) => forceRefresh ? 'fresh' : 'expired')
    const fetchMock = vi.mocked(fetch)
    fetchMock
      .mockResolvedValueOnce(new Response('unauthorized', { status: 401 }))
      .mockResolvedValueOnce(jsonResponse({ files: [{ id: 'file-1', version: '1' }] }))
      .mockResolvedValueOnce(new Response('[]', { status: 200 }))

    await expect(loadTasksFromDrive(provider)).resolves.toMatchObject({ tasks: [] })
    expect(provider).toHaveBeenNthCalledWith(1, false)
    expect(provider).toHaveBeenNthCalledWith(2, true)
  })

  it('stops after a second unauthorized response', async () => {
    const provider = vi.fn(async () => 'token')
    const fetchMock = vi.mocked(fetch)
    fetchMock
      .mockResolvedValueOnce(new Response('unauthorized', { status: 401 }))
      .mockResolvedValueOnce(new Response('still unauthorized', { status: 401 }))

    await expect(loadTasksFromDrive(provider)).rejects.toBeInstanceOf(DriveAuthorizationError)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(provider).toHaveBeenCalledTimes(2)
  })

  it('paginates discovery and reports duplicate files', async () => {
    const fetchMock = vi.mocked(fetch)
    fetchMock
      .mockResolvedValueOnce(jsonResponse({
        nextPageToken: 'page-2',
        files: [{ id: 'file-1', version: '1', appProperties: { purpose: 'primary-sync' } }],
      }))
      .mockResolvedValueOnce(jsonResponse({
        files: [{ id: 'file-2', version: '1', appProperties: { purpose: 'primary-sync' } }],
      }))
      .mockResolvedValueOnce(new Response('[]', { status: 200 }))
      .mockResolvedValueOnce(new Response('[]', { status: 200 }))

    const snapshot = await loadTasksFromDrive(getToken)

    expect(String(fetchMock.mock.calls[1][0])).toContain('pageToken=page-2')
    expect(snapshot.duplicateFileIds).toEqual(['file-2'])
  })

  it('verifies uploaded task, habit, and habit-entry content', async () => {
    const task: PendingTask = {
      id: 'task-1',
      title: 'Task',
      startDate: '2026-07-28',
      endDate: '2026-08-01',
      groupName: 'Office',
      createdAt: '2026-07-28T00:00:00.000Z',
      updatedAt: '2026-07-28T00:00:00.000Z',
      synced: true,
    }
    const habit: Habit = {
      id: 'habit-1',
      name: 'Read',
      color: '#198754',
      category: 'Study',
      priority: 0,
      evaluation: { type: 'binary' },
      schedule: { type: 'everyDay' },
      startDate: '2026-07-28',
      createdAt: '2026-07-28T00:00:00.000Z',
      updatedAt: '2026-07-28T00:00:00.000Z',
      synced: true,
    }
    const habitEntry: HabitEntry = {
      id: 'habit-1:2026-07-28',
      habitId: 'habit-1',
      date: '2026-07-28',
      state: 'completed',
      value: 1,
      targetSnapshot: 1,
      createdAt: '2026-07-28T12:00:00.000Z',
      updatedAt: '2026-07-28T12:00:00.000Z',
      synced: true,
    }
    const plan: PendingPlan = {
      id: 'plan-1',
      title: 'Deep work',
      startDate: '2026-07-28',
      startTime: '09:00',
      endTime: '11:00',
      endDate: '2026-08-04',
      isRepeating: true,
      repeatDays: [1, 5],
      linkedTaskId: null,
      linkedTaskIds: ['task-1', 'task-2'],
      linkedHabitId: null,
      createdAt: '2026-07-28T00:00:00.000Z',
      updatedAt: '2026-07-28T00:00:00.000Z',
      synced: true,
    }
    const fetchMock = vi.mocked(fetch)
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ id: 'file-1', version: '1' }, 200, { ETag: 'one' }))
      .mockResolvedValueOnce(jsonResponse({ id: 'file-1', version: '2' }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        schemaVersion: 4,
        taskGroups: ['Office'],
        tasks: [{ ...task, synced: undefined }],
        habits: [{ ...habit, synced: undefined }],
        habitEntries: [{ ...habitEntry, synced: undefined }],
        plans: [{ ...plan, synced: undefined }],
      }), { status: 200 }))
      .mockResolvedValueOnce(jsonResponse({ id: 'file-1', version: '3' }))

    await expect(saveTasksToDrive(
      getToken,
      [task],
      { id: 'file-1', version: '1' },
      [habit],
      [habitEntry],
      [plan],
    ))
      .resolves.toMatchObject({ version: '2' })
    expect(fetchMock.mock.calls[1][1]?.headers).toMatchObject({ 'If-Match': 'one' })
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body))).toMatchObject({
      schemaVersion: 4,
      tasks: [{ groupName: 'Office' }],
      taskGroups: ['Office'],
      habits: [{ id: 'habit-1', name: 'Read' }],
      habitEntries: [{ id: 'habit-1:2026-07-28', state: 'completed' }],
      plans: [{ id: 'plan-1', title: 'Deep work', startTime: '09:00', repeatDays: [1, 5], linkedTaskIds: ['task-1', 'task-2'] }],
    })
  })
})
