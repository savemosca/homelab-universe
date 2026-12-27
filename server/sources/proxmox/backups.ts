import type { Body } from '../../../shared/universe.ts'

/** One run of vzdump, for one machine or for many. */
export interface Task { upid: string; node: string; starttime: number; endtime?: number; status?: string }
/** A backup in a storage. Proxmox Backup Server also says whether it could be read back. */
export interface Copy { vmid?: number; ctime: number; verification?: { state?: string } }
export interface Outcome { at: number; ok: boolean }
/** What is known of one machine: its latest run, its newest good one, and the newest copy that is really there. */
export interface Record { run?: Outcome; done?: number; copy?: number; broken?: boolean }

/** How the backup of each machine ended. The status of a run says only that one of them failed. */
export function outcomes(log: string[]): Map<number, boolean> {
  const out = new Map<number, boolean>()
  for (const line of log) {
    const [, what, id] = line.match(/\b(Starting|Finished) Backup of VM (\d+)/) ?? line.match(/^ERROR: (Backup) of VM (\d+) failed/) ?? []
    // One that began and never came to an end did not work.
    if (id) out.set(Number(id), what === 'Finished')
  }
  return out
}

/** Newest first or not: the order of what comes in does not matter. */
export function gather(runs: { task: Task; result: Map<number, boolean> }[], copies: Copy[]) {
  const all = new Map<number, Record>(), of = (id: number) => all.get(id) ?? all.set(id, {}).get(id)!
  for (const { task, result } of runs) for (const [id, ok] of result) {
    const r = of(id), at = (task.endtime ?? task.starttime) * 1000
    if (!r.run || at > r.run.at) r.run = { at, ok }
    if (ok && at > (r.done ?? 0)) r.done = at
  }
  for (const c of copies) {
    if (!c.vmid) continue
    const r = of(c.vmid)
    if (c.verification?.state === 'failed') r.broken = true
    else r.copy = Math.max(r.copy ?? 0, c.ctime * 1000)
  }
  return all
}

/** `planned`: it is in a job. One in no job, and never saved, gets no word: the to-do list tells of those. */
export function backupOf(r: Record | undefined, planned: boolean, maxAgeHours: number, /** All copies were seen, so one that is not there is gone. */ sure = false, now = Date.now()): Body['backup'] {
  if (!r && !planned) return
  // A copy that is there counts more than a log which says that one was made.
  const at = r?.copy ?? (sure || r?.broken ? undefined : r?.done), failed = r?.run?.ok === false && r.run.at > (at ?? 0)
  return { at: at ? new Date(at).toISOString() : undefined, failed, good: !failed && !!at && now - at < maxAgeHours * 36e5 }
}
