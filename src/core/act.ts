import type { Act } from '../../shared/ask.ts'
import type { LensId } from '../../shared/rules/lens.ts'
import { useStore } from './store.ts'
import type { TourMode } from '../../shared/rules/tour.ts'

/** Does on the map what an answer asks for: the same as the reader's own hand, and no more. */
export function perform(act: Act) {
  const s = useStore.getState(), now = () => useStore.getState()
  switch (act.kind) {
    case 'open': return s.visit(act.id)
    case 'light': s.travel({}); return s.set({ filter: { ids: act.ids } })
    case 'simulate': return s.simulate(act.id)
    case 'overview': return s.travel({})
    case 'end': if (s.tour) s.endTour(); if (s.past) s.toPresent(); if (now().impact) now().simulate(); return
    case 'colour': s.travel({}); return s.colourBy(act.to as LensId)
    case 'tour': return s.startTour(act.to as TourMode)
    case 'theme': return s.set({ themeId: act.to })
    case 'crt': return s.set({ crt: act.on })
    case 'music': return s.set({ music: act.on })
    case 'past': return void s.lookBack(Date.now() - act.hours * 36e5)
    case 'legend': return s.set({ panel: 'legend' })
  }
}
