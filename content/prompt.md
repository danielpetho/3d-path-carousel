Set up a 3D path carousel in this project: image cards that travel along a 3D bezier path, built with React Three Fiber. It works in any React app (Vite, Next.js, Remix and so on).

This is usually an existing project, so fit in, don't take over:
- First look at how the project is built: its framework, router, package manager, styling, and where components live. Follow those conventions, and add the carousel only where the user asked for it. If they didn't say where, add it as a new page or route, or a section on a page they name, and leave every other page, layout and global style alone.
- Add only the carousel. Don't set a page or section background color, and don't add titles, taglines, captions, labels, hint text ("drag to explore", "press D…"), logos, headers or footers around it. The carousel sits on whatever background the page already has, and the user adds their own content.
- If the project is empty, create the smallest app that can host it with the user's preferred framework (Vite + React if they have none), with a plain page that only holds the carousel.

1. Get the component
- Add it with the shadcn CLI, which copies the source into the project and installs `three`, `@react-three/fiber`, `@react-three/drei` and `@types/three` with the project's package manager:
  ```sh
  npx shadcn@latest add {{SITE_URL}}/r/path-marquee-editor.json
  ```
  This adds `components/path-carousel.tsx` (exports `<PathCarousel />`) and the development-only path editor in `components/path-carousel-editor/` (under `src/` if the project has one). Run it with the project's runner (`pnpm dlx`, `yarn dlx` or `bunx` instead of `npx`) if that is what the project uses.
- If the project has no `components.json` yet, the CLI asks to create one. Don't run `shadcn init`: it sets up Tailwind and a theme the carousel doesn't need. Instead write a minimal `components.json` at the project root, then run the command again:
  ```json
  { "$schema": "https://ui.shadcn.com/schema.json", "style": "new-york", "rsc": false, "tsx": true, "tailwind": { "config": "", "css": "", "baseColor": "neutral", "cssVariables": true }, "aliases": { "components": "@/components", "utils": "@/lib/utils" } }
  ```
  Set `rsc` to true for Next.js App Router, and `tsx` to false in a JavaScript project. You can delete the file afterwards.
- `path-carousel.tsx` starts with a "use client" directive. Keep it: frameworks with React Server Components need it, and everything else ignores it.

2. Set up the scene
- Put the carousel in a plain container that only gives it a size (for example the full viewport height), with no background, padding or decoration. `<PathCarousel />` fills its parent and creates its own transparent canvas and camera. If fog is on, set its color to the page's existing background color; never change the page to match the fog.
- Use the camera, path and settings given under "Your carousel" at the end of this prompt (if there is none, use the component's defaults and a gentle S-shaped path). Pass `path`, `loop` and `camera` as props, and spread the options as props.
- For the cards, use simple solid colors, not photos or placeholder image services. `images` takes URLs, so make each color a tiny SVG data URL and pass the list; it repeats across the cards:
  ```ts
  const colors = ["#ff6b57", "#ffb347", "#ffe066", "#7bd389", "#4ecdc4", "#5b8def", "#9b7bea", "#f78fb3"];
  const images = colors.map((color) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="${color}"/></svg>`)}`);
  ```
  The user can swap in real images later.

3. Add live tweaks with DialKit
- DialKit is a small panel of live controls: https://dialkit.dev. Follow its agent guide, https://dialkit.dev/agent, to install it and set it up for this project's framework (its styles imported once, and its panel rendered once near the root of the app).
- Next to the carousel, register a DialKit panel named "Path carousel" with a control for each option, starting from the values under "Your carousel": sliders for count, speed, cardSize, rotation, depth and roundness; toggles for autoplay, alignToPath and drag; and folders for hover, glass and fog, each with an enabled toggle and its numbers. Feed the values into `<PathCarousel />`, passing `false` for hover, glass or fog when its folder is turned off.

4. Add the path editor, for development only
- The editor lets the user reshape the path in 3D, right in their app. The shadcn command above already added it in `path-carousel-editor/`, next to `path-carousel.tsx`; its files import `../path-carousel`, so keep that layout.
- It needs no new dependencies and brings its own plain CSS, so it works with any styling setup.
- In development, render `<PathCarouselEditor />` from `path-carousel-editor/path-editor.tsx` in place of `<PathCarousel />`, with the same props. In production keep `<PathCarousel />`. Use the framework's own development flag (for example `import.meta.env.DEV` in Vite, `process.env.NODE_ENV === "development"` in Next.js) and load the editor with a lazy or dynamic import, so it never ships in the production bundle.
- Keep the path and loop in a file of their own (for example `carousel-path.ts`), so making an edit permanent means pasting into one place. The loop is part of the path: the editor closes it when the pen clicks the first point, so it is not a DialKit control.
- Tell the user how to use it: press D to fly into the editor and D again (or Done) to leave. Drag anchors and handles, box-select several and move them with the gizmo, draw with the pen (P), and click the first point to close the path. Hold Space to pan and Option to orbit, press ? for every shortcut, and Cmd/Ctrl+Z to undo. Edits are saved in the browser until the path in code changes; "Copy path" copies `{ loop, path }` to paste into the path file.

5. Check it
- Run the app, open the page, and confirm the cards follow the path, fade in from the far end, and respond to dragging, scrolling and the DialKit panel.
- Confirm nothing else changed: the rest of the app looks and works as before, and the carousel's page has no added background color or text.
- In development, press D, drag a point and watch the cards follow it in the preview, then press D to go back.

If the shadcn command fails, the same files are at {{SITE_URL}}/r/path-marquee.json and {{SITE_URL}}/r/path-marquee-editor.json: each `files[].content` is one file to save at its `target`. If you can reach neither, build the carousel from this spec instead, with the same props:

API: <PathCarousel path images loop count speed autoplay cardSize rotation depth roundness alignToPath drag wheel intro hover glass fog camera />, where hover, glass and fog take an options object or false.

Path
- The path is a list of bezier anchors, each with an incoming and outgoing handle, joined into cubic segments (optionally closed into a loop).
- Sample it once by arc length (about 512 evenly spaced points with tangents) so cards stay evenly spaced however the handles are pulled. Every frame, read positions from this table instead of evaluating the curve.
- One shared phase moves everything: card i sits at progress (phase + i / count) mod 1. Turn each card to face along the path tangent (yaw only).

Cards
- Each card is a rounded square plane, cover-fitting its image in a custom shader with an exact rounded-box signed distance for the corners, and three's fog chunks so far cards fade into the background.
- Optional thickness: a rounded extruded slab between a front and a back image plane. The back plane is rotated 180° so the image isn't mirrored.
- Frosted glass: blur the image only near the edges, strongest at the rim and easing to a sharp middle. Get the blur from the texture's mip chain (textureLod with a level that rises toward the edge, plus 8 rotated taps), not a render pass. Make the frosted edges partly see-through and add a faint milky veil and a hairline highlight, brighter along the top. With glass on, hide the slab's caps and keep its side walls, so the see-through edges show the cards behind instead of grey.
- Blend only when something is actually translucent; otherwise render opaque with alpha-to-coverage corners. Switching is per draw call, so it never recompiles shaders.

Interaction
- Drag: pick the path point nearest the pointer on screen, then project each pointer move onto the path's on-screen direction (finite difference of projected samples) so the grabbed spot stays under the finger. Clamp big steps where the path points at the camera. Keep a little release velocity that decays, unless the pointer paused before letting go.
- Wheel: each scroll adds a speed boost that decays over about a second, and its sign sets the direction. Ease into direction changes instead of flipping.
- Hover: lift the hovered card and slow the whole carousel, both eased. Use a fixed-size invisible hit plane that covers the lifted card, so the hover doesn't flicker as the card rises. Drop the lift while dragging.

Intro
- Load every image first (one Suspense boundary), render a few frames with all cards invisible so texture uploads and shader compiles finish, then fade the cards in one by one from the far end of the path toward the camera (about 1.1 s each, staggered, the whole wave within about 1.6 s). Fade the slab together with its card.

Polish
- Respect prefers-reduced-motion: no autoplay, no intro, no eased lift.
- Pull the camera back on narrow screens (zoom = min(1, aspect / 1.35)).
- Clean up listeners, pointer capture, geometries and materials.

The full source is also on GitHub: {{GITHUB_URL}}
