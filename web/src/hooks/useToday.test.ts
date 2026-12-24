import { act, renderHook } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { useToday } from './useToday'

it('advances at local midnight and catches up after suspension', () => {
  vi.useFakeTimers()
  try {
    vi.setSystemTime(new Date(2026, 11, 31, 23, 59, 59))
    const { result, unmount } = renderHook(useToday)
    expect(result.current).toBe('2026-12-31')
    act(() => vi.advanceTimersByTime(1000))
    expect(result.current).toBe('2027-01-01')
    vi.setSystemTime(new Date(2027, 0, 3))
    act(() => { document.dispatchEvent(new Event('visibilitychange')) })
    expect(result.current).toBe('2027-01-03')
    unmount()
  } finally {
    vi.useRealTimers()
  }
})
