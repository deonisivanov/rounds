import { useEffect, useState } from 'react'

export function useTapGuard() {
  const [cooldown, setCooldown] = useState(false)
  useEffect(() => {
    if (!cooldown) return
    const timer = setTimeout(() => setCooldown(false), 350)
    return () => clearTimeout(timer)
  }, [cooldown])
  return { cooldown, guard: () => setCooldown(true) }
}
