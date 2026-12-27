/** What the scene says about its own drawing, for those outside of it. */
export const drawn = {
  /** Pictures since the page was opened. */
  count: 0,
  /** Size of the picture before it is scaled up, as a part of the window: shapes measured in pixels need it. */
  scale: 1,
  /** Asks for the next picture as a file. */
  save: undefined as ((canvas: HTMLCanvasElement) => void) | undefined,
}
