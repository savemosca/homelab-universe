import { create } from 'zustand'
import { MOST_VIEWS, type View, type ViewsState } from '../../shared/views.ts'

/** What this browser keeps for itself, where it may not change what all share. */
const own = (): View[] => { try { const l = JSON.parse(localStorage.getItem('views') ?? '[]') as unknown; return Array.isArray(l) ? (l as View[]).filter((v) => typeof v?.id === 'string' && typeof v.name === 'string') : [] } catch { return [] } }

interface Views {
  shared: View[]; own: View[]
  /** The list that changes here goes to the server, for everybody. */
  forAll: boolean
  load(mayManage: boolean): Promise<void>
  /** Says what went wrong. */
  save(views: View[]): Promise<string | undefined>
}
export const useViews = create<Views>((set, get) => ({
  shared: [], own: own(), forAll: false,
  async load(mayManage) {
    const told = await fetch('/api/views', { cache: 'no-store' }).then((r) => (r.ok ? r.json() as Promise<ViewsState> : undefined), () => undefined)
    if (told) set({ shared: told.views, forAll: mayManage && told.canKeep })
  },
  async save(views) {
    if (views.length > MOST_VIEWS) return `There can be ${MOST_VIEWS} views at most.`
    if (!get().forAll) { localStorage.setItem('views', JSON.stringify(views)); set({ own: views }); return }
    const reply = await fetch('/api/manage/views', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ views }) }).catch(() => undefined)
    if (!reply?.ok) return ((await reply?.json().catch(() => undefined)) as { trouble?: string } | undefined)?.trouble ?? 'That could not be kept.'
    set({ shared: views })
  },
}))
export const allViews = () => { const { shared, own } = useViews.getState(); return [...shared, ...own] }
