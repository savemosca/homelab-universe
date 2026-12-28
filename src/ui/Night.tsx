import { useEffect, useState } from 'react'
import { hoursOf, isNight } from '../../shared/rules/opening.ts'
import { useStore } from '../core/store.ts'

const hours = hoursOf(new URLSearchParams(location.search).get('night'))

/** A touch lifts it for a minute. What is under it goes on, almost unseen. */
export function Night() {
  const [dark, setDark] = useState(false), idle = useStore((s) => s.idle)
  useEffect(() => {
    if (!hours) return
    const look = () => setDark(isNight(hours, new Date().getHours()))
    look()
    const t = setInterval(look, 30000)
    return () => clearInterval(t)
  }, [])
  const [lifted, setLifted] = useState(false)
  useEffect(() => { if (!idle) return setLifted(true); const t = setTimeout(() => setLifted(false), 60000); return () => clearTimeout(t) }, [idle])
  // Nobody has touched it since it opened.
  useEffect(() => { const t = setTimeout(() => setLifted(false), 5000); return () => clearTimeout(t) }, [])
  return hours ? <div className="night" data-on={dark && !lifted} aria-hidden="true" /> : null
}
