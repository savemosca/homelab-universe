# Writing a theme

A theme is an entry in `src/themes/index.ts` and a folder. `src/themes/types.ts` is the whole interface. There are two ways to
make one.

**Recolour the city.** `src/scene/` draws islands, buildings and motion, and the theme only decides how they look.
`src/themes/blueprint/` is the shortest complete example. `scene.tsx` exports `Backdrop`, what surrounds the islands, and
`Effects`, the post-processing. The entry holds a `look`: the colours of land, buildings and states. Set `look.flat` for ink and
outlines instead of light.

**Bring a world of your own.** `scene.tsx` exports `World`, which draws everything inside the canvas. `src/themes/planets/` does
this. It reads the same store: `view.boards` says what runs where, `layout` how much room each app takes, `impact` what a
simulation changes. `src/scene/shared.tsx` has the camera, the labels, the lines between apps and the arrival animation.

Both also need:

1. `Intro.tsx`. It must call `onDone`, offer a way to skip, and cope with data that has not arrived yet.
2. In the entry: name, swatch, CSS variables for the interface, and the `legend`, up to three signs that explain the picture.
3. `tab`, the drawing for the browser tab.
4. A picture for the theme picker, `public/art/theme-<id>.webp`, 640 by 400, taken from the demo.
5. Optionally a `Screen`, a layer over the whole window. `src/themes/crt/` is an old colour tube: `Effects` bends and scans the
   scene, `Crt` does the same for the interface. Use both or neither.

Rules that keep every theme usable:

- **Free memory must stand out**: keep it clearly apart from memory in use.
- **Motion carries meaning.** Decoration that moves competes with an app that moved.
- **Things stay where they are.** Planets sway but do not turn away, so that an app is found where it was left.
- **Respect reduced motion** with `reducedMotion()`.
- **Clamp shader inputs.** One NaN pixel turns the frame black once bloom is on.
