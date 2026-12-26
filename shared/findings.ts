/** A known hole in a package of an image. */
export interface Hole { id: string; pkg: string; installed: string; fixed?: string; severity: string; /** Known to be used by attackers. */ exploited?: boolean; title?: string }
export interface Findings {
  at: string
  /** By image, as the pod names it. Images without anything worth telling have empty lists. */
  images: Record<string, { exploited: number; critical: number; holes: Hole[] }>
  /** Images that could not be read. */
  failed: string[]
}
