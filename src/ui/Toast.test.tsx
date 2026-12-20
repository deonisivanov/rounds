// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { Toast } from './Toast'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('preserves five seconds to undo and stops taps while fading', () => {
  vi.useFakeTimers()
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  const onClose = vi.fn()
  render(<Toast commandId="charge" onClose={onClose} />)
  act(() => vi.advanceTimersByTime(4999))
  expect(screen.getByRole('button')).toBeEnabled()
  act(() => vi.advanceTimersByTime(1))
  expect(screen.getByRole('status')).toHaveAttribute('data-phase', 'leaving')
  expect(screen.getByRole('button')).toBeDisabled()
  expect(onClose).not.toHaveBeenCalled()
  act(() => vi.advanceTimersByTime(300))
  expect(onClose).toHaveBeenCalledOnce()
  expect(screen.queryByRole('status')).toBeNull()
})

it('skips the animation for reduced motion', () => {
  vi.useFakeTimers()
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  render(<Toast commandId="charge" />)
  act(() => vi.advanceTimersByTime(5000))
  expect(screen.queryByRole('status')).toBeNull()
})
