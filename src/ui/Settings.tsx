import { useRef, useState } from 'react'
import { inspect, restore, serialize } from '../data/backup'
import { totals } from '../ledger/money'
import errors from '../locales/ru/domain.json'
import ui from '../locales/ru/ui.json'
import type { State, Theme } from '../model'
import { pending } from '../schedule/plan'
import type { EditorProps } from './App'
import { Sheet } from './DecisionSheet'
import { useWrite, zl } from './Toast'

export function Settings({ state, today, close, saved }: EditorProps) {
  const { run, error, busy } = useWrite()
  const [preview, setPreview] = useState<{ raw: string; data: State }>()
  const [problem, setProblem] = useState('')
  const [working, setWorking] = useState(false)
  const lock = useRef(false)
  const disabled = busy || working
  function download() {
    try {
      const link = document.createElement('a')
      link.href = URL.createObjectURL(
        new Blob([serialize(state)], { type: 'application/json' }),
      )
      link.download = `Rounds-${today}.json`
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 60000)
    } catch {
      setProblem(ui.exportError)
    }
  }
  async function load(file: File) {
    setWorking(true)
    setProblem('')
    try {
      const raw = await file.text()
      setPreview({ raw, data: inspect(raw) })
    } catch {
      setProblem(ui.readError)
    } finally {
      setWorking(false)
    }
  }
  async function confirmImport() {
    if (!preview || lock.current) return
    lock.current = true
    setWorking(true)
    try {
      const next = await restore(preview.raw, state.revision)
      saved({ noticeId: `restore-${next.revision}`, message: ui.restored })
    } catch (e) {
      setProblem(
        e instanceof Error && e.message === errors.dataChanged
          ? ui.reopenSettings
          : ui.restoreError,
      )
    } finally {
      lock.current = false
      setWorking(false)
    }
  }
  const summary = preview && totals(preview.data)
  return (
    <Sheet
      title={ui.settings}
      onClose={() => {
        if (!disabled) close()
      }}
    >
      <label>
        {ui.theme}
        <select
          value={state.theme}
          disabled={disabled || !!preview}
          onChange={(e) =>
            run(
              { type: 'theme', theme: e.target.value as Theme },
              state.revision,
              saved,
              ui.themeSaved,
            )
          }
        >
          <option value="system">{ui.system}</option>
          <option value="light">{ui.light}</option>
          <option value="dark">{ui.dark}</option>
        </select>
      </label>
      <h3>{ui.backup}</h3>
      <p>{ui.backupHint}</p>
      {preview && summary ? (
        <>
          <div>
            {ui.balance} {zl(summary.balance)}
          </div>
          <div>
            {ui.reserve} {zl(summary.reserve)}
          </div>
          <div>
            {ui.pendingReserveHint}{' '}
            {zl(pending(preview.data, today).reduce((sum, x) => sum + x.price, 0))}
          </div>
          <p>
            {ui.replaceWarning
              .replace('{sessions}', String(preview.data.sessions.length))
              .replace('{payments}', String(preview.data.payments.length))}
          </p>
          <button
            type="button"
            className="primary"
            disabled={disabled}
            onClick={confirmImport}
          >
            {ui.replaceData}
          </button>
          <button
            type="button"
            disabled={disabled}
            className="link"
            onClick={() => {
              setPreview(undefined)
              setProblem('')
            }}
          >
            {ui.cancelImport}
          </button>
        </>
      ) : (
        <>
          <button
            type="button"
            className="secondary"
            disabled={disabled}
            onClick={download}
          >
            {ui.download}
          </button>
          <label>
            {ui.restore}
            <input
              type="file"
              accept=".json,application/json"
              disabled={disabled}
              onChange={(e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (file) void load(file)
              }}
            />
          </label>
        </>
      )}
      {(problem || error) && <p role="alert">{problem || error}</p>}
    </Sheet>
  )
}
