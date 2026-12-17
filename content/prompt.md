Build a 3D path carousel in React with three.js, @react-three/fiber and @react-three/drei: square image cards that travel along a 3D bezier path, seen from a fixed camera.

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

API: <PathCarousel path images loop count speed autoplay cardSize rotation depth roundness alignToPath drag wheel intro hover glass fog camera />, where hover, glass and fog take an options object or false.
