import { OrbitControls } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import {
	type ComponentRef,
	useCallback,
	useEffect,
	useRef,
	useState,
	type RefObject,
} from "react";
import { MOUSE, type PerspectiveCamera, TOUCH, Vector3 } from "three";
import type { Tool } from "./path";

type OrbitControlsImpl = ComponentRef<typeof OrbitControls>;
type Vec3 = [number, number, number];
/** Where a camera sits and what it looks at. */
export type CameraView = { position: Vec3; target: Vec3 };

export const PRESENTATION_CAMERA: [number, number, number] = [0, 3, 16];

export const EDITOR_CAMERA: [number, number, number] = [22, 15, 24];
export const EDITOR_TARGET: [number, number, number] = [6, 3, 5];

const DEFAULT_PRESENTATION: CameraView = {
	position: PRESENTATION_CAMERA,
	target: [0, 0, 0],
};
const DEFAULT_EDITOR: CameraView = {
	position: EDITOR_CAMERA,
	target: EDITOR_TARGET,
};

// The same keys and buttons move the camera in every tool: right-drag orbits,
// middle-drag pans, scroll zooms. The left button belongs to the tool (box select
// or pen) unless Space (hand: pan) or Option (orbit) is held.
const MOUSE_BUTTONS = {
	move: { LEFT: -1 as MOUSE, MIDDLE: MOUSE.PAN, RIGHT: MOUSE.ROTATE },
	pen: { LEFT: -1 as MOUSE, MIDDLE: MOUSE.PAN, RIGHT: MOUSE.ROTATE },
	hand: { LEFT: MOUSE.PAN, MIDDLE: MOUSE.PAN, RIGHT: MOUSE.ROTATE },
	orbit: { LEFT: MOUSE.ROTATE, MIDDLE: MOUSE.PAN, RIGHT: MOUSE.ROTATE },
};
const TOUCHES = {
	move: { ONE: TOUCH.ROTATE, TWO: TOUCH.DOLLY_PAN },
	pen: { ONE: -1 as TOUCH, TWO: TOUCH.DOLLY_PAN },
	hand: { ONE: TOUCH.PAN, TWO: TOUCH.DOLLY_PAN },
	orbit: { ONE: TOUCH.ROTATE, TWO: TOUCH.DOLLY_PAN },
};

export function CarouselCamera({
	debug,
	transitioning,
	tool = "move",
	resetKey = 0,
	presentation = DEFAULT_PRESENTATION,
	editor = DEFAULT_EDITOR,
}: {
	debug: boolean;
	/** The view the carousel is shown from, flown back to when editing ends. */
	presentation?: CameraView;
	/** The editor's starting view, and where Reset view returns. */
	editor?: CameraView;
	/** Change it to fly back to the original editor view. */
	resetKey?: number;
	transitioning?: RefObject<boolean>;
	tool?: Tool;
}) {
	const controls = useRef<OrbitControlsImpl>(null!);
	const { camera, gl } = useThree();
	const previousDebug = useRef(debug);
	const initialized = useRef(false);
	const editorView = useRef({
		position: new Vector3(...editor.position),
		target: new Vector3(...editor.target),
	});
	const views = useRef({ presentation, editor });
	views.current = { presentation, editor };
	const flight = useRef<{
		from: Vector3;
		to: Vector3;
		fromTarget: Vector3;
		toTarget: Vector3;
		elapsed: number;
		duration: number;
	} | null>(null);
	const [moving, setMoving] = useState(false);
	const previousReset = useRef(resetKey);

	const flyTo = useCallback(
		(to: Vector3, toTarget: Vector3) => {
			flight.current = {
				from: camera.position.clone(),
				to,
				fromTarget: controls.current.target.clone(),
				toTarget,
				elapsed: 0,
				duration: window.matchMedia("(prefers-reduced-motion: reduce)").matches
					? 0
					: 0.55,
			};
			controls.current.enabled = false;
			if (transitioning) transitioning.current = true;
			setMoving(true);
		},
		[camera, transitioning],
	);

	useEffect(() => {
		if (!controls.current) return;
		if (!initialized.current) {
			initialized.current = true;
			if (debug) {
				controls.current.target.copy(editorView.current.target);
				controls.current.update();
			}
			return;
		}
		if (previousDebug.current === debug) return;
		if (previousDebug.current && !flight.current) {
			editorView.current = {
				position: camera.position.clone(),
				target: controls.current.target.clone(),
			};
		}
		previousDebug.current = debug;
		if (debug) {
			flyTo(
				editorView.current.position.clone(),
				editorView.current.target.clone(),
			);
		} else
			flyTo(
				new Vector3(...views.current.presentation.position),
				new Vector3(...views.current.presentation.target),
			);
	}, [debug, camera, flyTo]);

	useEffect(() => {
		if (previousReset.current === resetKey) return;
		previousReset.current = resetKey;
		if (!debug || !controls.current) return;
		editorView.current = {
			position: new Vector3(...views.current.editor.position),
			target: new Vector3(...views.current.editor.target),
		};
		flyTo(
			editorView.current.position.clone(),
			editorView.current.target.clone(),
		);
	}, [resetKey, debug, flyTo]);

	// Trackpads, like Figma: a two-finger swipe pans and a pinch zooms. A mouse
	// wheel (whole, large steps on one axis) still zooms through OrbitControls.
	useEffect(() => {
		const element = gl.domElement;
		const right = new Vector3();
		const up = new Vector3();
		const offset = new Vector3();
		const onWheel = (event: WheelEvent) => {
			const orbit = controls.current;
			if (!orbit?.enabled) return;
			const mouseWheel =
				!event.ctrlKey &&
				(event.deltaMode !== 0 ||
					(event.deltaX === 0 &&
						Number.isInteger(event.deltaY) &&
						Math.abs(event.deltaY) >= 50));
			if (mouseWheel) return;
			event.preventDefault();
			event.stopImmediatePropagation();
			offset.copy(camera.position).sub(orbit.target);
			if (event.ctrlKey) {
				// Pinch arrives as a wheel event with ctrlKey held.
				const length = Math.min(
					orbit.maxDistance,
					Math.max(orbit.minDistance, offset.length() * Math.exp(event.deltaY * 0.01)),
				);
				offset.setLength(length);
				camera.position.copy(orbit.target).add(offset);
			} else {
				const fov = (camera as PerspectiveCamera).fov ?? 50;
				const perPixel =
					(2 * offset.length() * Math.tan(((fov / 2) * Math.PI) / 180)) /
					element.clientHeight;
				right.setFromMatrixColumn(camera.matrix, 0).multiplyScalar(event.deltaX * perPixel);
				up.setFromMatrixColumn(camera.matrix, 1).multiplyScalar(-event.deltaY * perPixel);
				const move = right.add(up);
				camera.position.add(move);
				orbit.target.add(move);
			}
			orbit.update();
		};
		// Capture runs before OrbitControls' own wheel listener on the same element.
		element.addEventListener("wheel", onWheel, { capture: true, passive: false });
		return () => element.removeEventListener("wheel", onWheel, { capture: true });
	}, [camera, gl]);

	useFrame((_, delta) => {
		const animation = flight.current;
		if (!animation || !controls.current) return;
		animation.elapsed += delta;
		const t = animation.duration
			? Math.min(1, animation.elapsed / animation.duration)
			: 1;
		const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
		camera.position.lerpVectors(animation.from, animation.to, ease);
		controls.current.target.lerpVectors(
			animation.fromTarget,
			animation.toTarget,
			ease,
		);
		controls.current.update();
		if (t === 1) {
			flight.current = null;
			if (transitioning) transitioning.current = false;
			controls.current.enabled = debug;
			setMoving(false);
		}
	});

	return (
		<OrbitControls
			ref={controls}
			makeDefault
			enabled={debug && !moving}
			enablePan
			mouseButtons={MOUSE_BUTTONS[tool]}
			touches={TOUCHES[tool]}
			screenSpacePanning
			enableDamping={false}
			minDistance={2}
			maxDistance={200}
		/>
	);
}
