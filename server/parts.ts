import type { Body } from '../shared/universe.ts'

/** What the parts of a product do, told from their names. The first that fits counts. Pictures are in public/icons/parts. */
const parts: [RegExp, string][] = [
  [/^workers?$/, 'worker'], [/^(auth|oauth|oauth2)$/, 'auth'], [/^api$/, 'api'], [/^(beat|scheduler|cron)$/, 'schedule'], [/^webhook$/, 'webhook'],
  [/^(exporter|metrics)$/, 'metrics'], [/^(alerts?|alertmanager|notifications?|notifier)$/, 'alert'], [/^(bootstrap|init|setup|migrate|migrations?|prepull)$/, 'setup'],
  [/^(cleanup|cleaner|nodesclean|gc)$/, 'clean'], [/^(sync|relay)$/, 'sync'], [/^sandbox$/, 'sandbox'], [/^(indexer|discovery)$/, 'search'],
  [/^(agent|node|speaker|daemonset|driver|plugin)$/, 'agent'], [/^(controller|operator|manager|master|cainjector|recommender|autoscaler)$/, 'control'], [/^server$/, 'server'],
]
/** These have a logo of their own, which then is the mark. */
const stores = /^(postgres|postgresql|mariadb|mysql|mongo|mongodb|redis|valkey|clickhouse|elasticsearch|opensearch)$/

/** `thing-queue-worker`: what it does, and the names under which the product itself may be known, the longest first. */
export function partOf(body: Body): { mark: string; store: boolean; of: string[] } | undefined {
  // What has its own address is a product, whatever it is called.
  if (body.kind !== 'app' || body.url) return
  const words = body.id.split('/').pop()!.toLowerCase().split('-')
  const store = words.findIndex((w, i) => i > 0 && stores.test(w))
  const known = store > 0 ? undefined : parts.map(([test, mark]) => ({ mark, at: words.findIndex((w) => test.test(w)) })).find((p) => p.at >= 0 && (p.at > 0 || words.length === 1))
  const at = store > 0 ? store : known?.at
  if (at === undefined) return
  return { mark: store > 0 ? words[store] : known!.mark, store: store > 0, of: words.slice(0, at).map((_, i) => words.slice(0, at - i).join('-')) }
}
