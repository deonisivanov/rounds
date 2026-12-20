import { useEffect, useRef, useState } from 'react'
import type { Action } from '../data/commands'
import { commit, readState } from '../data/db'
import errors from '../locales/ru/domain.json'
import ui from '../locales/ru/ui.json'
import type { Day, Money } from '../model'

export function zl(amount: Money) {
  const digits = String(Math.abs(amount)).padStart(3, '0')
  return (
    (amount < 0 ? '−' : '') +
    digits.slice(0, -2).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') +
    (amount % 100 ? `,${digits.slice(-2)}` : '') +
    ' zł'
  )
}
export function dateText(day: Day, weekday?: 'short' | 'long') {
  const text = new Date(day).toLocaleDateString('ru-RU', {
    day: 'numeric',
    month: 'long',
    weekday,
    timeZone: 'UTC',
  })
  return text[0].toUpperCase() + text.slice(1)
}
export type Notice = { noticeId: string; message: string; commandId?: string }
export function useWrite() {
  const lock = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function run(
    action: Action,
    revision: number,
    onSaved: (notice: Notice) => void,
    message: string,
  ) {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setError('')
    let id: string
    let changed: boolean
    try {
      id = crypto.randomUUID()
      const next = await commit({ action, id, expectedRevision: revision })
      changed = next.revision !== revision
    } catch (e) {
      if (e instanceof Error && e.message === errors.dataChanged) {
        setError(ui.reopenForm)
        return
      }
      setError(
        (e instanceof Error && Object.values(errors).includes(e.message)
          ? `${e.message}. `
          : `${ui.saveError} `) + ui.retry,
      )
      return
    } finally {
      lock.current = false
      setBusy(false)
    }
    const canUndo =
      'sessionId' in action ||
      action.type === 'add' ||
      action.type === 'clearPlan' ||
      (action.type === 'plan' && action.mode !== 'rebuild')
    onSaved({
      noticeId: id,
      message,
      commandId: canUndo && changed ? id : undefined,
    })
  }
  return { busy, error, run }
}
export function Toast({
  message = ui.done,
  commandId,
  onClose,
}: Partial<Notice> & { onClose?: () => void }) {
  const [phase, setPhase] = useState<'open' | 'leaving' | 'closed'>('open')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const undoLock = useRef(false)
  const close = useRef(onClose)
  useEffect(() => {
    close.current = onClose
  })
  useEffect(() => {
    if (phase === 'closed') {
      close.current?.()
      return
    }
    if (busy) return
    if (phase === 'leaving') {
      if (!window.matchMedia?.('(prefers-reduced-motion: no-preference)').matches) {
        setPhase('closed')
        return
      }
      // Fallback when the browser cancels the exit animation.
      const fallback = setTimeout(() => setPhase('closed'), 300)
      return () => clearTimeout(fallback)
    }
    const timer = setTimeout(() => setPhase('leaving'), commandId ? 5000 : 2500)
    return () => clearTimeout(timer)
  }, [busy, commandId, phase])
  async function undo() {
    if (!commandId || undoLock.current || phase !== 'open') return
    undoLock.current = true
    setBusy(true)
    try {
      await commit({
        id: crypto.randomUUID(),
        expectedRevision: (await readState()).revision,
        action: { type: 'undo', commandId },
      })
      setPhase('leaving')
    } catch {
      setError(ui.undoError)
    } finally {
      undoLock.current = false
      setBusy(false)
    }
  }
  return phase !== 'closed' ? (
    <aside
      className="toast"
      role="status"
      data-phase={phase}
      onAnimationEnd={(event) => {
        if (event.animationName === 'toast-exit') setPhase('closed')
      }}
    >
      <i aria-hidden>{error ? '!' : '✓'}</i>
      {error ? <span role="alert">{error}</span> : <b>{message}</b>}
      {commandId && (
        <button
          type="button"
          className="link"
          disabled={busy || phase !== 'open'}
          onClick={undo}
        >
          {ui.undo}
        </button>
      )}
    </aside>
  ) : null
}
