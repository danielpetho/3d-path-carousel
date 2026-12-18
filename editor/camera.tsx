import { OrbitControls } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { MOUSE, TOUCH, Vector3 } from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import type { Tool } from "@/components/toolbar";

export const PRESENTATION_CAMERA: [number, number, number] = [0, 3, 16];

export const EDITOR_CAMERA: [number, number, number] = [22, 15, 24];
export const EDITOR_TARGET: [number, number, number] = [6, 3, 5];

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
}: {
	debug: boolean;
	/** Change it to fly back to the original editor view. */
	resetKey?: number;
	transitioning?: RefObject<boolean>;
	tool?: Tool;
}) {
	const controls = useRef<OrbitControlsImpl>(null!);
	const { camera } = useThree();
	const previousDebug = useRef(debug);
	const initialized = useRef(false);
	const editorView = useRef({
		position: new Vector3(...EDITOR_CAMERA),
		target: new Vector3(...EDITOR_TARGET),
	});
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
		} else flyTo(new Vector3(...PRESENTATION_CAMERA), new Vector3());
	}, [debug, camera, flyTo]);

	useEffect(() => {
		if (previousReset.current === resetKey) return;
		previousReset.current = resetKey;
		if (!debug || !controls.current) return;
		editorView.current = {
			position: new Vector3(...EDITOR_CAMERA),
			target: new Vector3(...EDITOR_TARGET),
		};
		flyTo(
			editorView.current.position.clone(),
			editorView.current.target.clone(),
		);
	}, [resetKey, debug, flyTo]);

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
