import { useEffect, useState, type ReactNode } from 'react'
import type { Body } from '../../shared/universe.ts'

/** A picture, or what stands in for it. One that fails to load is asked for again after a while. */
export function Picture({ src, className, children }: { src?: string; className?: string; children: ReactNode }) {
  const [failed, setFailed] = useState(false)
  useEffect(() => setFailed(false), [src])
  useEffect(() => {
    if (!failed) return
    const t = setTimeout(() => setFailed(false), 20000)
    return () => clearTimeout(t)
  }, [failed])
  return src && !failed ? <img className={className} src={src} alt="" onError={() => setFailed(true)} /> : children
}

/** The icon of a body. A part of a product has the icon of the product, and a mark for what it does. */
export function BodyPicture({ body, className, children }: { body: Pick<Body, 'icon' | 'badge'>; className?: string; children: ReactNode }) {
  const icon = <Picture className={className} src={body.icon}>{children}</Picture>
  return body.badge && body.icon ? <span className={`badged ${className ?? ''}`}>{icon}<Picture className="badge" src={body.badge}>{null}</Picture></span> : icon
}
