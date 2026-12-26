# Writing a theme

The scene decides shapes, places and motion, so that every theme tells the same truth. A theme decides how it looks.
`src/themes/types.ts` is the whole interface, and `src/themes/blueprint/` is the shortest complete example.

1. Create `src/themes/<id>/scene.tsx` with a default export that satisfies `ThemeScene`: `Backdrop`, what surrounds the
   islands, and `Effects`, the post-processing.
2. Create `src/themes/<id>/Intro.tsx`. It must call `onDone`, offer a way to skip, and cope with data that has not
   arrived yet.
3. Optionally add a `Screen`, a layer over the whole window such as the CRT glass.
4. Add an entry to the list in `src/themes/index.ts`: name, swatch, CSS variables for the interface, and the `look`,
   which holds the colours of land, buildings and states. Set `look.flat` for ink and outlines instead of light.

Rules that keep every theme usable:

- **Free memory must stand out**: keep `grass` clearly apart from `board` and `overhead`.
- **Motion carries meaning.** Decoration that moves competes with a building that moved.
- **Respect reduced motion** with `reducedMotion()`.
- **Clamp shader inputs.** One NaN pixel turns the frame black once bloom is on.
