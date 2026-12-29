/** What the address of the page says about how it opens. */

/** `?intro=on` puts the desk before a tour too. */
export const startsAtDesk = (query: URLSearchParams) => (query.get('intro') === 'on' ? true : query.get('intro') !== 'off' && !['tour', 'sky', 'awake'].some((k) => query.has(k)))

/** `?repeat=off` decides for one page, and so for one screen. Otherwise it is as it was last set. */
export const repeats = (query: URLSearchParams, kept?: string | null) => (query.get('repeat') ?? kept) !== 'off'

/** `?night=22-7`: dark between these hours, for a screen in a bedroom or a hall. */
export function hoursOf(text: string | null): [number, number] | undefined {
  const m = text?.match(/^(\d{1,2})-(\d{1,2})$/), from = Number(m?.[1]), to = Number(m?.[2])
  return m && from < 24 && to < 24 && from !== to ? [from, to] : undefined
}
export const isNight = ([from, to]: [number, number], hour: number) => (from < to ? hour >= from && hour < to : hour >= from || hour < to)
