import { useThree } from "@react-three/fiber";
import {
	type RefObject,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
} from "react";
import type { Group } from "three";
import { createWorldGizmo } from "./world-gizmo";

type Props = {
	object: RefObject<Group>;
	snap: boolean;
	onDragStart: () => void;
	onDragEnd: () => void;
	onObjectChange: () => void;
	/** Hide and ignore the gizmo (e.g. while a point handle is dragged) without unmounting it. */
	suspended?: boolean;
};

// The current Three.js gizmo keeps its arrowheads on positive world axes.
export function WorldTransformControls(props: Props) {
	const { camera, gl, controls: orbit, invalidate } = useThree();
	const transform = useMemo(() => createWorldGizmo(camera), [camera]);
	const latest = useRef(props);
	latest.current = props;
	useLayoutEffect(() => {
		transform.setMode("translate");
		transform.setSpace("world");
		transform.setSize(0.75);
		transform.setTranslationSnap(props.snap ? 0.25 : null);
		if (props.object.current) transform.attach(props.object.current);
		return () => {
			transform.detach();
		};
	}, [transform, props.object, props.snap]);
	useEffect(() => {
		const navigation = orbit as unknown as { enabled: boolean } | null;
		let wasEnabled = navigation?.enabled ?? true;
		transform.connect(gl.domElement);
		const dragging = (event: { value: unknown }) => {
			if (event.value) {
				wasEnabled = navigation?.enabled ?? true;
				if (navigation) navigation.enabled = false;
			} else if (navigation) navigation.enabled = wasEnabled;
		};
		const start = () => latest.current.onDragStart();
		const end = () => latest.current.onDragEnd();
		const changeObject = () => latest.current.onObjectChange();
		const redraw = () => invalidate();
		transform.addEventListener("dragging-changed", dragging);
		transform.addEventListener("mouseDown", start);
		transform.addEventListener("mouseUp", end);
		transform.addEventListener("objectChange", changeObject);
		transform.addEventListener("change", redraw);
		return () => {
			if (transform.dragging && navigation) navigation.enabled = wasEnabled;
			transform.removeEventListener("dragging-changed", dragging);
			transform.removeEventListener("mouseDown", start);
			transform.removeEventListener("mouseUp", end);
			transform.removeEventListener("objectChange", changeObject);
			transform.removeEventListener("change", redraw);
			transform.dispose();
		};
	}, [transform, gl, orbit, invalidate]);
	// Unmounting mid-press would restore orbit navigation during a point drag, so the
	// gizmo stays mounted and is suspended instead.
	useLayoutEffect(() => {
		const navigation = orbit as unknown as { enabled: boolean } | null;
		if (props.suspended) {
			// If the press also grabbed the gizmo, end that drag so it can't fight the point drag.
			if (transform.dragging)
				(
					transform as unknown as { pointerUp: (pointer: null) => void }
				).pointerUp(null);
			if (navigation) navigation.enabled = false;
		}
		transform.enabled = !props.suspended;
		transform.getHelper().visible = !props.suspended;
		invalidate();
	}, [props.suspended, transform, orbit, invalidate]);
	return <primitive object={transform.getHelper()} dispose={null} />;
}
