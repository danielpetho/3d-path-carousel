"use client";

/**
 * Path Marquee — https://3d-path-marquee.danielpetho.com
 * By Daniel Petho — https://x.com/nonzeroexitcode
 *
 * Image cards that travel along a 3D bezier path. Drag to move them along the
 * path (as seen from the camera), scroll to speed up or reverse, hover to lift.
 * Cards can be frosted glass panes with see-through edges, and fade into fog.
 *
 * Requires: three, @react-three/fiber, @react-three/drei.
 * Design a path at https://3d-path-marquee.danielpetho.com (press D) and paste it in.
 */

import { useTexture } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import {
	memo,
	type RefObject,
	Suspense,
	useEffect,
	useMemo,
	useRef,
} from "react";
import {
	CubicBezierCurve3,
	CurvePath,
	DoubleSide,
	ExtrudeGeometry,
	FrontSide,
	type Group,
	MathUtils,
	MeshStandardMaterial,
	type PerspectiveCamera,
	Shape,
	ShaderMaterial,
	type Texture,
	UniformsLib,
	UniformsUtils,
	Vector3,
} from "three";

// ---------------------------------------------------------------------------
// Types and defaults
// ---------------------------------------------------------------------------

export type Vec3 = [number, number, number];

/** One bezier anchor with its two handles, in world units. */
export type PathPoint = { anchor: Vec3; incoming: Vec3; outgoing: Vec3 };

export type GlassOptions = {
	/** Peak blur at the edges, in texture mip levels (0–7). */
	blur: number;
	/** How far the frost reaches in from the edges, in card widths (0–0.5). */
	edge: number;
	/** How see-through the frosted edges are (0–1). */
	fade: number;
	/** Milky veil and light rim (0–1). */
	sheen: number;
};

export type FogOptions = {
	/** Match your page background. */
	color: string;
	near: number;
	far: number;
};

export type HoverOptions = {
	/** How far a hovered card rises, in world units. */
	lift: number;
	/** Seconds for the lift and slowdown to settle. */
	duration: number;
	/** Carousel speed while a card is hovered (1 = no slowdown). */
	speed: number;
};

export type PathCarouselOptions = {
	/** Number of cards spread evenly along the path. */
	count: number;
	/** Travel speed; negative runs backwards. */
	speed: number;
	/** Move on its own (turned off for prefers-reduced-motion). */
	autoplay: boolean;
	/** Card width in world units. */
	cardSize: number;
	/** Card rotation around its vertical axis, in degrees. */
	rotation: number;
	/** Card thickness (0 = flat, double-sided pane). */
	depth: number;
	/** Corner radius as a fraction of the card (0–0.45). */
	roundness: number;
	/** Turn cards to follow the path direction. */
	alignToPath: boolean;
	/** Drag cards along the path. */
	drag: boolean;
	/** Mouse wheel speeds the carousel up and reverses it. */
	wheel: boolean;
	/** Staggered fade-in once every image has loaded. */
	intro: boolean;
	hover: HoverOptions | false;
	glass: GlassOptions | false;
	fog: FogOptions | false;
};

export const DEFAULT_OPTIONS: PathCarouselOptions = {
	count: 66,
	speed: -0.7,
	autoplay: true,
	cardSize: 1.3,
	rotation: 90,
	depth: 0.015,
	roundness: 0,
	alignToPath: true,
	drag: true,
	wheel: true,
	intro: true,
	hover: { lift: 0.3, duration: 0.25, speed: 0.2 },
	glass: { blur: 2.2, edge: 0.11, fade: 0.23, sheen: 0.05 },
	fog: false,
};

// Intro: each card fades in over INTRO_DURATION, INTRO_STAGGER apart, all within ~INTRO_SPREAD.
const INTRO_DURATION = 1.1;
const INTRO_STAGGER = 0.07;
const INTRO_SPREAD = 1.6;

// Wheel: each pixel of scroll adds speed (multiples of the base speed), capped and
// decaying; direction changes ease in rather than flip.
const SCROLL_BOOST_PER_PIXEL = 0.08;
const SCROLL_MAX_BOOST = 30;
const SCROLL_BOOST_DECAY = 2.5;
const SCROLL_DIRECTION_EASE = 6;

// ---------------------------------------------------------------------------
// Path: bezier segments, sampled once by arc length so cards stay evenly spaced
// ---------------------------------------------------------------------------

export function buildPath(points: PathPoint[], loop = false) {
	const path = new CurvePath<Vector3>();
	const v = (p: Vec3) => new Vector3(...p);
	points.forEach((p, i) => {
		if (!loop && i === points.length - 1) return;
		const next = points[(i + 1) % points.length];
		const segment = new CubicBezierCurve3(
			v(p.anchor),
			v(p.outgoing),
			v(next.incoming),
			v(next.anchor),
		);
		segment.arcLengthDivisions = 1000;
		path.add(segment);
	});
	return path;
}

export function samplePath(curve: CurvePath<Vector3>, divisions = 512) {
	const points = curve.getSpacedPoints(divisions);
	const tangents = points.map((_, i) =>
		points[Math.min(divisions, i + 1)]
			.clone()
			.sub(points[Math.max(0, i - 1)])
			.normalize(),
	);
	return { points, tangents, divisions };
}
export type PathSamples = ReturnType<typeof samplePath>;

function readPathSample(
	samples: PathSamples,
	progress: number,
	position: Vector3,
	tangent: Vector3,
) {
	const distance = Math.max(0, Math.min(1, progress)) * samples.divisions;
	const index = Math.min(samples.divisions - 1, Math.floor(distance));
	const fraction = distance - index;
	position.lerpVectors(
		samples.points[index],
		samples.points[index + 1],
		fraction,
	);
	tangent
		.lerpVectors(samples.tangents[index], samples.tangents[index + 1], fraction)
		.normalize();
}

const wrap = (value: number) => ((value % 1) + 1) % 1;

// ---------------------------------------------------------------------------
// Drag: follow the path as seen from the camera
// ---------------------------------------------------------------------------

type ScreenProjector = (point: Vector3) => { x: number; y: number } | null;

/** Path progress (0–1) whose on-screen position is closest to the pointer. */
function nearestScreenProgress(
	samples: PathSamples,
	project: ScreenProjector,
	pointerX: number,
	pointerY: number,
) {
	let best = 0;
	let bestDistance = Number.POSITIVE_INFINITY;
	samples.points.forEach((point, index) => {
		const screen = project(point);
		if (!screen) return;
		const distance = (screen.x - pointerX) ** 2 + (screen.y - pointerY) ** 2;
		if (distance < bestDistance) {
			bestDistance = distance;
			best = index / samples.divisions;
		}
	});
	return best;
}

const before = new Vector3();
const after = new Vector3();
const scratchTangent = new Vector3();

/**
 * Pointer travel projected onto the path's on-screen direction, in progress units,
 * so the grabbed spot stays under the pointer. `maxStep` guards against jumps where
 * the path runs almost straight at the camera.
 */
function screenDragStep(
	samples: PathSamples,
	project: ScreenProjector,
	progress: number,
	deltaX: number,
	deltaY: number,
	maxStep = 0.05,
) {
	const epsilon = 1 / samples.divisions;
	const from = wrap(progress - epsilon);
	const to = wrap(progress + epsilon);
	// Near the ends of an open path, sample one-sided instead of across the seam.
	const a = to < from ? progress : from;
	const b = to < from ? Math.min(1, progress + epsilon) : to;
	readPathSample(samples, a, before, scratchTangent);
	readPathSample(samples, b, after, scratchTangent);
	const start = project(before);
	const end = project(after);
	if (!start || !end || b <= a) return 0;
	const dx = (end.x - start.x) / (b - a);
	const dy = (end.y - start.y) / (b - a);
	const lengthSquared = dx * dx + dy * dy;
	if (lengthSquared < 1e-6) return 0;
	const step = (deltaX * dx + deltaY * dy) / lengthSquared;
	return Math.max(-maxStep, Math.min(maxStep, step));
}

// ---------------------------------------------------------------------------
// Card image: rounded, cover-fit, fog-aware, optionally frosted at the edges
// ---------------------------------------------------------------------------

const vertexShader = /* glsl */ `
	#include <common>
	#include <fog_pars_vertex>
	varying vec2 vUv;
	void main() {
		vUv = uv;
		vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
		gl_Position = projectionMatrix * mvPosition;
		#include <fog_vertex>
	}
`;

const fragmentShader = /* glsl */ `
	#include <common>
	#include <fog_pars_fragment>
	uniform sampler2D map;
	uniform float imageAspect;
	uniform float radius;
	uniform float frosted;
	uniform float frost;
	uniform float edge;
	uniform float fade;
	uniform float sheen;
	uniform float seed;
	uniform float opacity;
	varying vec2 vUv;
	// Exact signed distance (negative inside), so frost can measure depth from the edge.
	float roundBox(vec2 p, vec2 b, float r) {
		vec2 q = abs(p) - b + r;
		return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
	}
	void main() {
		float d = roundBox(vUv - 0.5, vec2(0.5), radius);
		float aa = fwidth(d);
		float alpha = 1.0 - smoothstep(-aa, aa, d);
		if (alpha <= 0.0) discard;
		// Cover-fit the image inside the square card; un-mirror it on a thin pane's back face.
		vec2 uv = vUv;
		if (!gl_FrontFacing) uv.x = 1.0 - uv.x;
		if (imageAspect > 1.0) uv.x = (uv.x - 0.5) / imageAspect + 0.5;
		else uv.y = (uv.y - 0.5) * imageAspect + 0.5;

		vec3 color;
		if (frosted > 0.5) {
			// Frost is strongest at the rim and eases off toward a sharp middle.
			// Blur comes from the mip chain: cheap, no extra render pass.
			float mask = 1.0 - smoothstep(0.0, max(edge, 0.001), -d);
			float angle = seed * 6.2831853;
			float lod = mask * frost;
			vec2 texel = 1.0 / vec2(textureSize(map, 0));
			vec2 spread = texel * exp2(lod) * 1.5;
			vec3 sum = textureLod(map, uv, lod).rgb;
			for (int i = 0; i < 8; i++) {
				float a = float(i) * 0.7853982 + angle;
				sum += textureLod(map, uv + vec2(cos(a), sin(a)) * spread, lod).rgb;
			}
			color = sum / 9.0;
			// Milky veil in frosted areas plus a hairline highlight, brighter along the top.
			float hairline = 1.0 - smoothstep(0.0, 0.012, -d);
			float top = smoothstep(0.3, 1.0, vUv.y);
			color = mix(color, vec3(1.0), sheen * (mask * 0.12 + hairline * (0.3 + 0.7 * top)));
			alpha *= 1.0 - fade * mask;
		} else {
			color = texture2D(map, uv).rgb;
		}
		gl_FragColor = vec4(color, alpha * opacity);
		#include <tonemapping_fragment>
		#include <colorspace_fragment>
		#include <fog_fragment>
	}
`;

function CardImage({
	url,
	radius,
	doubleSided,
	glass,
	seed,
	intro,
	...props
}: {
	url: string;
	radius: number;
	doubleSided?: boolean;
	glass: GlassOptions | false;
	seed: number;
	/** Intro opacity (0–1), read every frame. */
	intro: RefObject<number>;
	position?: Vec3;
	rotation?: Vec3;
}) {
	const texture = useTexture(url) as Texture;
	const material = useMemo(
		() =>
			new ShaderMaterial({
				uniforms: UniformsUtils.merge([
					UniformsLib.fog,
					{
						map: { value: null },
						imageAspect: { value: 1 },
						radius: { value: 0 },
						frosted: { value: 0 },
						frost: { value: 0 },
						edge: { value: 0 },
						fade: { value: 0 },
						sheen: { value: 0 },
						seed: { value: 0 },
						opacity: { value: 1 },
					},
				]),
				vertexShader,
				fragmentShader,
				fog: true,
				toneMapped: false,
				transparent: true,
			}),
		[],
	);
	useEffect(() => () => material.dispose(), [material]);
	const image = texture.image as { width?: number; height?: number } | null;
	const uniforms = material.uniforms;
	uniforms.map.value = texture;
	uniforms.imageAspect.value =
		image?.width && image.height ? image.width / image.height : 1;
	uniforms.radius.value = Math.min(0.5, Math.max(0, radius));
	uniforms.frosted.value = glass ? 1 : 0;
	uniforms.frost.value = glass ? glass.blur : 0;
	uniforms.edge.value = glass ? glass.edge : 0;
	uniforms.fade.value = glass ? glass.fade : 0;
	uniforms.sheen.value = glass ? glass.sheen : 0;
	uniforms.seed.value = seed;
	material.side = doubleSided ? DoubleSide : FrontSide;
	// Blend only while fading in or when frost is see-through; otherwise opaque with
	// alpha-to-coverage corners. Blending is chosen per draw, so toggling never recompiles.
	const frostTranslucent = !!glass && glass.fade > 0;
	useFrame(() => {
		const opacity = intro.current;
		uniforms.opacity.value = opacity;
		const translucent = frostTranslucent || opacity < 1;
		material.transparent = translucent;
		material.alphaToCoverage = !translucent;
	});
	return (
		<mesh material={material} {...props}>
			<planeGeometry />
		</mesh>
	);
}

/** Rounded slab for card thickness. Groups: 0 = front/back caps, 1 = side walls. */
function cardGeometry(radius: number, depth: number) {
	const r = Math.max(0, Math.min(0.49, radius));
	const shape = new Shape();
	shape.moveTo(-0.5 + r, -0.5);
	shape.lineTo(0.5 - r, -0.5);
	if (r) shape.absarc(0.5 - r, -0.5 + r, r, -Math.PI / 2, 0, false);
	shape.lineTo(0.5, 0.5 - r);
	if (r) shape.absarc(0.5 - r, 0.5 - r, r, 0, Math.PI / 2, false);
	shape.lineTo(-0.5 + r, 0.5);
	if (r) shape.absarc(-0.5 + r, 0.5 - r, r, Math.PI / 2, Math.PI, false);
	shape.lineTo(-0.5, -0.5 + r);
	if (r) shape.absarc(-0.5 + r, -0.5 + r, r, Math.PI, Math.PI * 1.5, false);
	shape.closePath();
	return new ExtrudeGeometry(shape, {
		depth,
		bevelEnabled: false,
		steps: 1,
		curveSegments: 12,
	}).translate(0, 0, -depth / 2);
}

// ---------------------------------------------------------------------------
// Card
// ---------------------------------------------------------------------------

type Shared = {
	options: PathCarouselOptions;
	images: string[];
	path: RefObject<PathSamples>;
	phase: RefObject<number>;
	hovered: RefObject<Set<number>>;
	dragging: RefObject<unknown>;
	introStart: RefObject<number | null>;
	reduceMotion: RefObject<boolean>;
	bodyGeometry: ExtrudeGeometry | null;
	bodyMaterials: MeshStandardMaterial[];
};

const Card = memo(function Card({
	index,
	shared,
}: {
	index: number;
	shared: Shared;
}) {
	const { options } = shared;
	const object = useRef<Group>(null);
	const visual = useRef<Group>(null);
	const intro = useRef(0);
	const lift = useRef(0);
	const isHovered = useRef(false);
	const tangent = useMemo(() => new Vector3(), []);
	const solid = options.depth > 0;
	const seed = useMemo(() => {
		const value = Math.sin((index + 1) * 12.9898) * 43758.5453;
		return value - Math.floor(value);
	}, [index]);
	// Per-card copies of the shared body materials so each body fades with its cover.
	// They're created at mount and drawn (invisible) during the warm-up frames, so
	// nothing compiles once the intro is running.
	const bodyMaterials = useMemo(
		() =>
			shared.bodyMaterials.map((material) => {
				const copy = material.clone();
				copy.transparent = true;
				copy.opacity = 0;
				return copy;
			}),
		[shared.bodyMaterials],
	);
	useEffect(
		() => () => {
			for (const material of bodyMaterials) material.dispose();
		},
		[bodyMaterials],
	);
	const hovered = shared.hovered;
	useEffect(() => {
		isHovered.current = false;
		hovered.current.delete(index);
		return () => {
			hovered.current.delete(index);
		};
	}, [index, hovered]);

	useFrame((state, delta) => {
		if (!object.current) return;
		const start = shared.introStart.current;
		// Staggered from the far end of the path, capped so long carousels finish quickly.
		const delay =
			(options.count - 1 - index) *
			Math.min(INTRO_STAGGER, INTRO_SPREAD / options.count);
		const t =
			shared.reduceMotion.current || !options.intro
				? start === null
					? 0
					: 1
				: start === null
					? 0
					: MathUtils.clamp(
							(state.clock.elapsedTime - start - delay) / INTRO_DURATION,
							0,
							1,
						);
		intro.current = 1 - (1 - t) ** 3;
		bodyMaterials.forEach((material, slot) => {
			const source = shared.bodyMaterials[slot];
			material.visible = source.visible;
			material.color.copy(source.color);
			material.roughness = source.roughness;
			material.opacity = intro.current;
			// Opaque again once faded in (blending is chosen per draw, no recompile).
			material.transparent = intro.current < 1;
		});

		// One shared phase plus a fixed offset per card keeps spacing even at any count.
		const progress = wrap(shared.phase.current + index / options.count);
		readPathSample(
			shared.path.current,
			progress,
			object.current.position,
			tangent,
		);
		const hover = options.hover;
		const targetLift =
			hover && isHovered.current && !shared.dragging.current ? hover.lift : 0;
		lift.current =
			shared.reduceMotion.current || !hover
				? targetLift
				: MathUtils.damp(lift.current, targetLift, 3 / hover.duration, delta);
		if (visual.current)
			visual.current.position.y = lift.current / options.cardSize;
		if (options.alignToPath)
			object.current.rotation.set(0, Math.atan2(-tangent.z, tangent.x), 0);
		else object.current.rotation.set(0, 0, 0);
	});

	const url = shared.images[index % shared.images.length];
	const hover = options.hover;
	return (
		<group ref={object} scale={options.cardSize}>
			<group rotation={[0, (options.rotation * Math.PI) / 180, 0]}>
				<group ref={visual}>
					{solid && (
						<mesh
							geometry={shared.bodyGeometry ?? undefined}
							material={bodyMaterials}
							dispose={null}
						/>
					)}
					<CardImage
						url={url}
						radius={options.roundness}
						position={[0, 0, solid ? options.depth / 2 + 0.001 : 0]}
						doubleSided={!solid}
						glass={options.glass}
						seed={seed}
						intro={intro}
					/>
					{solid && (
						<CardImage
							url={url}
							radius={options.roundness}
							position={[0, 0, -options.depth / 2 - 0.001]}
							rotation={[0, Math.PI, 0]}
							glass={options.glass}
							seed={seed}
							intro={intro}
						/>
					)}
				</group>
				{hover && (
					// Fixed-size hit area that covers the lifted card, so the hover target
					// doesn't flicker as the card rises under a still pointer.
					<mesh
						position={[
							0,
							hover.lift / options.cardSize / 2,
							options.depth / 2 + 0.005,
						]}
						onPointerOver={(event) => {
							event.stopPropagation();
							isHovered.current = true;
							hovered.current.add(index);
						}}
						onPointerOut={() => {
							isHovered.current = false;
							hovered.current.delete(index);
						}}
					>
						<planeGeometry args={[1, 1 + hover.lift / options.cardSize]} />
						<meshBasicMaterial
							side={DoubleSide}
							colorWrite={false}
							depthWrite={false}
							transparent
						/>
					</mesh>
				)}
			</group>
		</group>
	);
});

/**
 * Mounts with the cards (inside their Suspense boundary) and starts the intro a few
 * frames after the first render, once texture uploads and shader compiles are done.
 */
function IntroClock({
	start,
	onStart,
	skip,
}: {
	start: RefObject<number | null>;
	onStart?: () => void;
	skip?: boolean;
}) {
	const frames = useRef(0);
	const startCallback = useRef(onStart);
	startCallback.current = onStart;
	useFrame((state) => {
		if (start.current !== null) return;
		if (skip) {
			start.current = Number.NEGATIVE_INFINITY;
			return;
		}
		if (++frames.current < 3) return;
		start.current = state.clock.elapsedTime;
		startCallback.current?.();
	});
	return null;
}

// ---------------------------------------------------------------------------
// Scene (use inside your own <Canvas>, or use <PathCarousel> below)
// ---------------------------------------------------------------------------

export type CarouselSceneProps = {
	samples: PathSamples;
	images: string[];
	options: PathCarouselOptions;
	/** Pause autoplay without changing options (e.g. while editing). */
	paused?: boolean;
	/** Turn off drag and wheel (e.g. when another control owns the pointer). */
	interactive?: boolean;
	/** Changing this replays the intro. */
	introKey?: number;
	/** Called when every image has loaded and the intro begins. */
	onIntroStart?: () => void;
	/** Show cards at full opacity right away. */
	skipIntro?: boolean;
	/** Hide the cards but keep the scene running (e.g. while editing the path). */
	showCards?: boolean;
};

export function CarouselScene({
	samples,
	images,
	options,
	paused = false,
	interactive = true,
	introKey = 0,
	onIntroStart,
	skipIntro,
	showCards = true,
}: CarouselSceneProps) {
	const { gl, get } = useThree();
	const path = useRef(samples);
	path.current = samples;
	const phase = useRef(0);
	const hovered = useRef(new Set<number>());
	const reduceMotion = useRef(false);
	const introStart = useRef<number | null>(null);
	const speedMultiplier = useRef(1);
	const velocity = useRef(0);
	const scrollBoost = useRef(0);
	const scrollDirection = useRef(1);
	const direction = useRef(1);
	const drag = useRef<{
		pointer: number;
		x: number;
		y: number;
		time: number;
		/** Path progress of the point being held; it follows the pointer along the path. */
		progress: number;
	} | null>(null);

	useEffect(() => {
		const query = window.matchMedia("(prefers-reduced-motion: reduce)");
		const update = () => {
			reduceMotion.current = query.matches;
		};
		update();
		query.addEventListener("change", update);
		return () => query.removeEventListener("change", update);
	}, []);

	// biome-ignore lint/correctness/useExhaustiveDependencies: introKey restarts the intro.
	useEffect(() => {
		introStart.current = null;
	}, [introKey]);

	// Wheel over the carousel: extra speed that decays, and a direction it eases toward.
	useEffect(() => {
		if (!interactive || !options.wheel) return;
		const target = gl.domElement.parentElement ?? gl.domElement;
		const wheel = (event: WheelEvent) => {
			const pixels = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY;
			if (pixels === 0) return;
			scrollDirection.current = Math.sign(pixels);
			scrollBoost.current = Math.min(
				SCROLL_MAX_BOOST,
				scrollBoost.current + Math.abs(pixels) * SCROLL_BOOST_PER_PIXEL,
			);
		};
		target.addEventListener("wheel", wheel, { passive: true });
		return () => target.removeEventListener("wheel", wheel);
	}, [gl, interactive, options.wheel]);

	// Drag along the path as seen from the camera.
	useEffect(() => {
		if (!interactive || !options.drag) {
			velocity.current = 0;
			return;
		}
		const canvas = gl.domElement;
		const projected = new Vector3();
		const project: ScreenProjector = (point) => {
			const { camera, size } = get();
			projected.copy(point).project(camera);
			if (projected.z > 1) return null;
			return {
				x: ((projected.x + 1) / 2) * size.width,
				y: ((1 - projected.y) / 2) * size.height,
			};
		};
		const down = (event: PointerEvent) => {
			if (event.button !== 0 || event.shiftKey) return;
			event.preventDefault();
			event.stopImmediatePropagation();
			const rect = canvas.getBoundingClientRect();
			drag.current = {
				pointer: event.pointerId,
				x: event.clientX,
				y: event.clientY,
				time: event.timeStamp,
				progress: nearestScreenProgress(
					path.current,
					project,
					event.clientX - rect.left,
					event.clientY - rect.top,
				),
			};
			velocity.current = 0;
			canvas.setPointerCapture(event.pointerId);
			canvas.style.cursor = "grabbing";
		};
		const move = (event: PointerEvent) => {
			const previous = drag.current;
			if (!previous || previous.pointer !== event.pointerId) return;
			event.preventDefault();
			event.stopImmediatePropagation();
			const distance = screenDragStep(
				path.current,
				project,
				previous.progress,
				event.clientX - previous.x,
				event.clientY - previous.y,
			);
			phase.current += distance;
			const seconds = Math.max(0.008, (event.timeStamp - previous.time) / 1000);
			velocity.current = MathUtils.clamp(distance / seconds, -2, 2);
			drag.current = {
				pointer: event.pointerId,
				x: event.clientX,
				y: event.clientY,
				time: event.timeStamp,
				progress: wrap(previous.progress + distance),
			};
		};
		const finish = (event: PointerEvent) => {
			if (drag.current?.pointer !== event.pointerId) return;
			event.stopImmediatePropagation();
			// A pause before release means no throw.
			if (
				event.type === "pointercancel" ||
				event.timeStamp - drag.current.time > 100
			)
				velocity.current = 0;
			drag.current = null;
			if (canvas.hasPointerCapture(event.pointerId))
				canvas.releasePointerCapture(event.pointerId);
			canvas.style.cursor = "grab";
		};
		canvas.style.cursor = "grab";
		canvas.style.touchAction = "none";
		canvas.addEventListener("pointerdown", down, true);
		canvas.addEventListener("pointermove", move, true);
		canvas.addEventListener("pointerup", finish, true);
		canvas.addEventListener("pointercancel", finish, true);
		return () => {
			const pointer = drag.current?.pointer;
			if (pointer !== undefined && canvas.hasPointerCapture(pointer))
				canvas.releasePointerCapture(pointer);
			drag.current = null;
			velocity.current = 0;
			canvas.style.cursor = "";
			canvas.style.touchAction = "";
			canvas.removeEventListener("pointerdown", down, true);
			canvas.removeEventListener("pointermove", move, true);
			canvas.removeEventListener("pointerup", finish, true);
			canvas.removeEventListener("pointercancel", finish, true);
		};
	}, [gl, get, interactive, options.drag]);

	const bodyGeometry = useMemo(
		() =>
			options.depth > 0 ? cardGeometry(options.roundness, options.depth) : null,
		[options.roundness, options.depth],
	);
	useEffect(() => () => bodyGeometry?.dispose(), [bodyGeometry]);
	const bodyMaterials = useMemo(
		() => [
			new MeshStandardMaterial({ color: "#e5e5e5", roughness: 0.7 }),
			new MeshStandardMaterial({ color: "#e5e5e5", roughness: 0.7 }),
		],
		[],
	);
	useEffect(
		() => () => {
			for (const material of bodyMaterials) material.dispose();
		},
		[bodyMaterials],
	);
	// With glass on, the caps hide so frosted rims see through the card; the walls
	// keep its thickness.
	const [caps, walls] = bodyMaterials;
	caps.visible = !options.glass;
	walls.color.set(options.glass ? "#f7f7f7" : "#e5e5e5");
	walls.roughness = options.glass ? 0.25 : 0.7;

	useFrame((_, delta) => {
		const step = Math.min(delta, 0.05);
		const hover = options.hover;
		const targetSpeed = hover && hovered.current.size > 0 ? hover.speed : 1;
		speedMultiplier.current = MathUtils.damp(
			speedMultiplier.current,
			targetSpeed,
			3 / (hover ? hover.duration : 0.25),
			step,
		);
		direction.current = MathUtils.damp(
			direction.current,
			scrollDirection.current,
			SCROLL_DIRECTION_EASE,
			step,
		);
		scrollBoost.current *= Math.exp(-SCROLL_BOOST_DECAY * step);
		if (drag.current) return;
		const playing = options.autoplay && !paused && !reduceMotion.current;
		const drive = (playing ? 1 : 0) + scrollBoost.current;
		phase.current +=
			step *
			options.speed *
			0.025 *
			speedMultiplier.current *
			direction.current *
			drive;
		phase.current += velocity.current * step * speedMultiplier.current;
		velocity.current *= Math.exp(-5 * step);
		if (Math.abs(velocity.current) < 0.00001) velocity.current = 0;
	});

	// Cards read the path through a ref, so a new path doesn't re-render them.
	const shared: Shared = useMemo(
		() => ({
			options,
			images,
			path,
			phase,
			hovered,
			dragging: drag,
			introStart,
			reduceMotion,
			bodyGeometry,
			bodyMaterials,
		}),
		[options, images, bodyGeometry, bodyMaterials],
	);
	// The same elements between renders, so React skips the cards entirely.
	const cards = useMemo(
		() =>
			Array.from({ length: shared.options.count }, (_, index) => (
				// biome-ignore lint/suspicious/noArrayIndexKey: cards are positional.
				<Card key={index} index={index} shared={shared} />
			)),
		[shared],
	);
	const fog = options.fog;
	return (
		<>
			{fog && (
				<fog
					attach="fog"
					args={[fog.color, fog.near, Math.max(fog.far, fog.near + 1)]}
				/>
			)}
			<ambientLight intensity={1.8} />
			<directionalLight position={[3, 8, 5]} intensity={2} />
			{/* One boundary: every image loads before any card shows, so texture uploads
			    never land mid-intro. */}
			<group visible={showCards}>
				<Suspense fallback={null}>
					{images.length > 0 && cards}
					<IntroClock
						start={introStart}
						onStart={onIntroStart}
						skip={skipIntro}
					/>
				</Suspense>
			</group>
		</>
	);
}

// ---------------------------------------------------------------------------
// <PathCarousel>: canvas, camera and scene in one
// ---------------------------------------------------------------------------

/** Pulls the camera back on narrow screens so the whole path stays in view. */
export function FitCamera({ target }: { target: Vec3 }) {
	const camera = useThree((state) => state.camera) as PerspectiveCamera;
	const size = useThree((state) => state.size);
	const [x, y, z] = target;
	useEffect(() => {
		camera.lookAt(x, y, z);
		camera.zoom = Math.min(1, size.width / size.height / 1.35);
		camera.updateProjectionMatrix();
	}, [camera, size.width, size.height, x, y, z]);
	return null;
}

export type PathCarouselProps = Partial<PathCarouselOptions> & {
	/** Bezier points, e.g. copied from the editor. */
	path: PathPoint[];
	/** Close the path into a loop. */
	loop?: boolean;
	/** Image URLs, repeated across the cards. */
	images: string[];
	camera?: { position: Vec3; target?: Vec3; fov?: number };
	/** Called when every image has loaded and the intro begins. */
	onIntroStart?: () => void;
	className?: string;
	style?: React.CSSProperties;
};

export function PathCarousel({
	path,
	loop = false,
	images,
	camera = { position: [0, 3, 16], target: [0, 0, 0], fov: 44 },
	onIntroStart,
	className,
	style,
	...overrides
}: PathCarouselProps) {
	const options = { ...DEFAULT_OPTIONS, ...overrides };
	const samples = useMemo(
		() => samplePath(buildPath(path, loop)),
		[path, loop],
	);
	return (
		<div
			className={className}
			style={{ position: "relative", width: "100%", height: "100%", ...style }}
		>
			<Canvas
				camera={{ position: camera.position, fov: camera.fov ?? 44 }}
				dpr={[1, 2]}
				gl={{ antialias: true }}
				fallback={null}
			>
				<FitCamera target={camera.target ?? [0, 0, 0]} />
				<CarouselScene
					samples={samples}
					images={images}
					options={options}
					onIntroStart={onIntroStart}
				/>
			</Canvas>
		</div>
	);
}
