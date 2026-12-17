import { Billboard, Line } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import { useEffect, useRef, useState } from "react";
import { type Camera, CubicBezierCurve3, Plane, Vector3 } from "three";
import type { BezierPoint } from "./path";

/** Which open end of the path the pen extends. */
export type PenEnd = "start" | "end";

type Props = {
	points: BezierPoint[];
	loop: boolean;
	end: PenEnd;
	/** The open end's hidden handle was just pulled out by the pen, so it shapes the next segment. */
	pulled: boolean;
	snap: boolean;
	/** Insert a point on segment `index` at curve parameter `t`. */
	onInsert: (index: number, t: number) => void;
	/** Add a corner point past `end`. */
	onAdd: (end: PenEnd, anchor: Vector3) => void;
	/** Pull the new point's handles toward `handle` (drawing direction). */
	onPull: (end: PenEnd, anchor: Vector3, handle: Vector3) => void;
	onPullEnd: () => void;
	/** Join the two open ends. */
	onClose: () => void;
};

const SEGMENT_RADIUS = 10; // px from the path that inserts instead of adding
const MARKER_RADIUS = 9; // px around an existing point that leaves it to the point
const STEPS = 48;

// Figma-like pen nib; the tip is the hotspot. Variants add "+" or "o" badges.
const nib = (badge = "") =>
	`url("data:image/svg+xml,${encodeURIComponent(
		`<svg xmlns='http://www.w3.org/2000/svg' width='28' height='28' viewBox='0 0 28 28'><path d='M3 25 5.6 15.5 14 7.1l6.9 6.9-8.4 8.4z' fill='white' stroke='black' stroke-width='1.3' stroke-linejoin='round'/><path d='M3 25l6.3-6.3' stroke='black' stroke-width='1.3'/><circle cx='10.5' cy='17.5' r='1.6' fill='white' stroke='black' stroke-width='1.3'/><path d='m14 7.1 2.4-2.4 6.9 6.9-2.4 2.4' fill='white' stroke='black' stroke-width='1.3' stroke-linejoin='round'/>${badge}</svg>`,
	)}") 3 25, crosshair`;
const CURSORS = {
	pen: nib(),
	insert: nib(
		"<path d='M21 20v6M18 23h6' stroke='black' stroke-width='1.5' stroke-linecap='round'/>",
	),
	close: nib(
		"<circle cx='21.5' cy='23' r='2.6' fill='white' stroke='black' stroke-width='1.3'/>",
	),
};

type Preview =
	| { kind: "insert"; position: Vector3 }
	| { kind: "band"; points: Vector3[] }
	| null;

function toScreen(point: Vector3, camera: Camera, rect: DOMRect) {
	const p = point.clone().project(camera);
	return {
		x: ((p.x + 1) / 2) * rect.width,
		y: ((1 - p.y) / 2) * rect.height,
		visible: p.z <= 1,
	};
}

/**
 * Pen tool: click to add a corner point, drag to pull out its handles, click the
 * path to insert a point, click the other open end to close the path.
 * New points sit on a camera-facing plane through the end being extended.
 */
export function PenTool(props: Props) {
	const { gl, camera } = useThree();
	const latest = useRef(props);
	latest.current = props;
	const [preview, setPreview] = useState<Preview>(null);

	useEffect(() => {
		const canvas = gl.domElement;
		let pull: { end: PenEnd; anchor: Vector3; pointer: number } | null = null;
		let frame = 0;
		// A pen press must not also reach R3F as a "missed" click that clears the selection.
		let suppressClick = false;

		const local = (event: PointerEvent) => {
			const rect = canvas.getBoundingClientRect();
			return { rect, x: event.clientX - rect.left, y: event.clientY - rect.top };
		};
		const endPoint = () => {
			const { points, end } = latest.current;
			return end === "end" ? points[points.length - 1] : points[0];
		};
		const planeHit = (event: PointerEvent, through: Vector3) => {
			const { rect, x, y } = local(event);
			const ndc = new Vector3(
				(x / rect.width) * 2 - 1,
				-(y / rect.height) * 2 + 1,
				0.5,
			).unproject(camera);
			const origin = camera.position.clone();
			const direction = ndc.sub(origin).normalize();
			const plane = new Plane().setFromNormalAndCoplanarPoint(
				camera.getWorldDirection(new Vector3()),
				through,
			);
			const hit = new Vector3();
			const denominator = plane.normal.dot(direction);
			if (Math.abs(denominator) < 1e-6) return null;
			const t = -(origin.dot(plane.normal) + plane.constant) / denominator;
			if (t < 0) return null;
			hit.copy(origin).addScaledVector(direction, t);
			if (latest.current.snap) {
				hit.x = Math.round(hit.x * 4) / 4;
				hit.y = Math.round(hit.y * 4) / 4;
				hit.z = Math.round(hit.z * 4) / 4;
			}
			return hit;
		};
		/** What a press at this spot would do. */
		const target = (event: PointerEvent) => {
			const { points, loop, end } = latest.current;
			const { rect, x, y } = local(event);
			const near = (point: Vector3, radius: number) => {
				const s = toScreen(point, camera, rect);
				return s.visible && (s.x - x) ** 2 + (s.y - y) ** 2 < radius ** 2;
			};
			if (!loop && points.length > 2) {
				const other = end === "end" ? points[0] : points[points.length - 1];
				if (near(other.anchor, MARKER_RADIUS)) return { kind: "close" } as const;
			}
			const onMarker = points.some((p, index) =>
				(["anchor", "incoming", "outgoing"] as const).some(
					(part) =>
						(loop ||
							((part !== "incoming" || index > 0) &&
								(part !== "outgoing" || index < points.length - 1))) &&
						near(p[part], MARKER_RADIUS),
				),
			);
			if (onMarker) return { kind: "marker" } as const;
			let best: { index: number; t: number; position: Vector3 } | null = null;
			let bestDistance = SEGMENT_RADIUS ** 2;
			const segments = loop ? points.length : points.length - 1;
			for (let index = 0; index < segments; index++) {
				const p = points[index],
					next = points[(index + 1) % points.length];
				const curve = new CubicBezierCurve3(
					p.anchor,
					p.outgoing,
					next.incoming,
					next.anchor,
				);
				for (let step = 1; step < STEPS; step++) {
					const t = step / STEPS;
					const position = curve.getPoint(t);
					const s = toScreen(position, camera, rect);
					const distance = (s.x - x) ** 2 + (s.y - y) ** 2;
					if (s.visible && distance < bestDistance) {
						bestDistance = distance;
						best = { index, t, position };
					}
				}
			}
			if (best) return { kind: "insert", ...best } as const;
			if (loop) return { kind: "none" } as const;
			return { kind: "add" } as const;
		};

		const hover = (event: PointerEvent) => {
			const action = target(event);
			canvas.style.cursor =
				action.kind === "insert"
					? CURSORS.insert
					: action.kind === "close"
						? CURSORS.close
						: action.kind === "marker"
							? "default"
							: CURSORS.pen;
			if (action.kind === "insert") {
				setPreview({ kind: "insert", position: action.position });
				return;
			}
			const edge = endPoint();
			const tip =
				action.kind === "close"
					? (latest.current.end === "end"
							? latest.current.points[0]
							: latest.current.points[latest.current.points.length - 1]
						).anchor
					: action.kind === "add"
						? planeHit(event, edge.anchor)
						: null;
			if (!tip) {
				setPreview(null);
				return;
			}
			// Rubber band: the segment the next click would create.
			const handle = latest.current.pulled
				? latest.current.end === "end"
					? edge.outgoing
					: edge.incoming
				: edge.anchor;
			const curve = new CubicBezierCurve3(edge.anchor, handle, tip, tip);
			setPreview({ kind: "band", points: curve.getPoints(32) });
		};

		const down = (event: PointerEvent) => {
			if (event.button !== 0) return;
			const action = target(event);
			if (action.kind === "marker") return; // the point handles its own drag
			event.preventDefault();
			event.stopImmediatePropagation();
			suppressClick = true;
			setPreview(null);
			if (action.kind === "insert") {
				latest.current.onInsert(action.index, action.t);
			} else if (action.kind === "close") {
				latest.current.onClose();
			} else if (action.kind === "add") {
				const end = latest.current.end;
				const anchor = planeHit(event, endPoint().anchor);
				if (!anchor) return;
				latest.current.onAdd(end, anchor);
				pull = { end, anchor, pointer: event.pointerId };
				canvas.setPointerCapture(event.pointerId);
			}
		};
		const move = (event: PointerEvent) => {
			if (pull) {
				event.stopImmediatePropagation();
				const handle = planeHit(event, pull.anchor);
				if (handle) latest.current.onPull(pull.end, pull.anchor, handle);
				return;
			}
			if (event.buttons !== 0 || event.pointerType === "touch") return;
			cancelAnimationFrame(frame);
			frame = requestAnimationFrame(() => hover(event));
		};
		const up = (event: PointerEvent) => {
			if (!pull) return;
			if (canvas.hasPointerCapture(pull.pointer))
				canvas.releasePointerCapture(pull.pointer);
			pull = null;
			latest.current.onPullEnd();
			hover(event);
		};
		const click = (event: MouseEvent) => {
			if (!suppressClick) return;
			suppressClick = false;
			event.stopImmediatePropagation();
		};
		const leave = () => {
			if (pull) return;
			cancelAnimationFrame(frame);
			setPreview(null);
		};

		canvas.style.cursor = CURSORS.pen;
		canvas.addEventListener("pointerdown", down, true);
		canvas.addEventListener("pointermove", move, true);
		canvas.addEventListener("pointerup", up, true);
		canvas.addEventListener("pointercancel", up, true);
		canvas.addEventListener("pointerleave", leave);
		canvas.addEventListener("click", click, true);
		return () => {
			cancelAnimationFrame(frame);
			if (pull) latest.current.onPullEnd();
			canvas.style.cursor = "";
			canvas.removeEventListener("pointerdown", down, true);
			canvas.removeEventListener("pointermove", move, true);
			canvas.removeEventListener("pointerup", up, true);
			canvas.removeEventListener("pointercancel", up, true);
			canvas.removeEventListener("pointerleave", leave);
			canvas.removeEventListener("click", click, true);
		};
	}, [gl, camera]);

	if (!preview) return null;
	if (preview.kind === "band")
		return (
			<Line
				points={preview.points}
				color="#0d99ff"
				lineWidth={1}
				depthTest={false}
				renderOrder={997}
			/>
		);
	return (
		<Billboard position={preview.position}>
			<mesh renderOrder={998} raycast={() => {}}>
				<circleGeometry args={[0.09, 32]} />
				<meshBasicMaterial
					color="#0d99ff"
					depthTest={false}
					depthWrite={false}
					toneMapped={false}
					transparent
					opacity={0.45}
					fog={false}
				/>
			</mesh>
		</Billboard>
	);
}
