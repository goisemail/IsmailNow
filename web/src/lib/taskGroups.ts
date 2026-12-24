import { accountStorageKey } from './accountStorage'

export interface TaskGroups {
  names: string[]
  pending: boolean
}

export function groupKey(name: string) {
  return name.trim().normalize().toLowerCase()
}

// Groups can exist without tasks. Merge independently created names across devices.
export function mergeGroupNames(...lists: string[][]): string[] {
  const names = new Map<string, string>()
  for (const list of lists) {
    for (const name of list) {
      const key = groupKey(name)
      if (key && !names.has(key)) names.set(key, name.trim())
    }
  }
  return [...names.values()]
}

export function loadGroups(ownerId: string): TaskGroups {
  const raw = localStorage.getItem(accountStorageKey(ownerId, 'taskGroups'))
  if (raw) {
    try {
      const groups = JSON.parse(raw)
      if (Array.isArray(groups?.names) && groups.names.every((name: unknown) => typeof name === 'string')) {
        return { names: groups.names, pending: groups.pending === true }
      }
    } catch {
      // A damaged group list should not prevent tasks from loading.
    }
  }
  return { names: [], pending: false }
}

export function saveGroups(ownerId: string, groups: TaskGroups) {
  localStorage.setItem(accountStorageKey(ownerId, 'taskGroups'), JSON.stringify(groups))
}
