import type { V1PodTemplateSpec, V1Service } from '@kubernetes/client-node'
import type { Link } from '../../../shared/universe.ts'

export interface Speaker { id: string; namespace: string; labels?: Record<string, string>; template?: V1PodTemplateSpec; host?: string }

/**
 * Which app calls which, read from the addresses in the settings of its containers: names of Services, host names of
 * routes, and addresses of machines. Only the match leaves this function, never a value. ConfigMaps and Secrets are
 * not read, so an address that is only there stays unknown.
 */
export function discover(apps: Speaker[], services: V1Service[], places: Map<string, string>): Link[] {
  const behind = new Map<string, string[]>()
  for (const s of services) {
    const selector = Object.entries(s.spec?.selector ?? {}), ns = s.metadata?.namespace ?? ''
    if (!selector.length) continue
    behind.set(`${ns}/${s.metadata?.name}`, apps.filter(a => a.namespace === ns && selector.every(([k, v]) => a.labels?.[k] === v)).map(a => a.id))
  }
  const hosts = new Map(places)
  for (const a of apps) if (a.host) hosts.set(a.host, a.id)
  const found = new Map<string, Link>()
  for (const a of apps) {
    const add = (to: string) => { if (to !== a.id) found.set(`${a.id} ${to}`, { from: a.id, to, kind: 'depends-on', found: true }) }
    for (const c of a.template?.spec?.containers ?? []) {
      for (const text of [...(c.env ?? []).map(e => e.value ?? ''), ...c.args ?? [], ...c.command ?? []]) {
        for (const [, name, ns] of text.matchAll(/(?<![\w.-])([a-z0-9][a-z0-9-]*)\.([a-z0-9][a-z0-9-]*)\.svc\b/g)) behind.get(`${ns}/${name}`)?.forEach(add)
        // A bare name is a Service of the same namespace, but only where an address stands: `db:5432`, `http://api/`.
        for (const [, name] of text.matchAll(/(?:^|:\/\/|[@,\s])([a-z0-9][a-z0-9-]*):\d{2,5}\b/g)) behind.get(`${a.namespace}/${name}`)?.forEach(add)
        for (const [, name] of text.matchAll(/(?::\/\/|@)([a-z0-9][a-z0-9-]*)(?=[/?]|$)/g)) behind.get(`${a.namespace}/${name}`)?.forEach(add)
        for (const [, host] of text.matchAll(/(?:^|:\/\/|[@,\s])([a-z0-9][a-z0-9-]*(?:\.[a-z0-9][a-z0-9-]*)+)(?=[:/?,\s]|$)/gi)) { const to = hosts.get(host.toLowerCase()); if (to) add(to) }
      }
      // Or only the name, in a variable that says that it is one.
      for (const e of c.env ?? []) if (e.value && /(^|_)(HOST|HOSTNAME|SERVER|ADDR(ESS)?)$/i.test(e.name)) behind.get(`${a.namespace}/${e.value}`)?.forEach(add)
    }
  }
  return [...found.values()]
}
