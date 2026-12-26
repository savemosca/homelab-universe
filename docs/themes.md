# Writing a theme

A theme draws the universe; it does not decide where things are or what a click does. `src/themes/types.ts` is the whole
interface, and `src/themes/blueprint/` is the shortest complete example.

1. Create `src/themes/<id>/scene.tsx` with a default export that satisfies `ThemeScene`: `Backdrop`, `Star`, `Planet`,
   `Orbit`, `Link`, `Boundary` and `Effects`, as react-three-fiber components.
2. Create `src/themes/<id>/Intro.tsx`. It must call `onDone`, offer a way to skip, and cope with data that has not
   arrived yet.
3. Optionally add a `Screen`, a layer over the whole window such as the CRT glass.
4. Add an entry to the list in `src/themes/index.ts`: name, swatch, CSS variables for the interface, and the legend.

Rules that keep every theme usable:

- **Motion carries meaning.** Tie each animation to a field of `Body`, and explain it in the legend.
- **Status reads without colour alone.** Give `down`, `degraded` and `dormant` a different shape or behaviour.
- **`detail` sets the budget.** `far` is drawn hundreds of times and must cost almost nothing. `near` is one system of up
  to about 50 worlds. Only one world is `close`.
- **Metrics change at every refresh.** Rebuild geometry when its shape changes, not when a number does.
- **Respect reduced motion** with `reducedMotion()`.
- **Clamp shader inputs.** One NaN pixel turns the frame black once bloom is on.
