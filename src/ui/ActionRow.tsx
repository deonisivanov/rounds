import type { ReactNode } from 'react'

const paths = {
  move: 'M6 5H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h7M10 5h5m4 0a2 2 0 0 1 2 2v3M8 3v4m9-4v4M3 10h18m-8 7h8m-3-3 3 3-3 3',
  kind: 'M3 7h17l-4-4M21 17H4l4 4',
  cancel: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM6 6l12 12',
  delete: 'M3 6h18M9 6V3h6v3m-10 0 1 14q0 1 1 1h10q1 0 1-1l1-14M10 10v7m4-7v7',
  restore: 'M3 10a9 9 0 1 1 2 8M3 4v6h6M12 7v5l3 2',
  add: 'M12 4v16M4 12h16',
  schedule:
    'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM8 3v4m8-4v4M3 10h18M8 15h.5m3.5 0h.5m3.5 0h.5',
}
type IconName = keyof typeof paths
export function ActionIcon({ name }: { name: IconName }) {
  return (
    <svg
      aria-hidden="true"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  )
}
export function ActionRow({
  icon,
  children,
  onClick,
  danger,
  disabled,
}: {
  icon: IconName
  children: ReactNode
  onClick: () => void
  danger?: boolean
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      className={danger ? 'action-row danger' : 'action-row'}
      disabled={disabled}
      onClick={onClick}
    >
      <ActionIcon name={icon} />
      {children}
    </button>
  )
}
