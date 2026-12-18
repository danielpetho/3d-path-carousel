import {
	type Camera,
	CylinderGeometry,
	Mesh,
	type Object3D,
	Vector3,
} from "three";
import { TransformControls } from "three/addons/controls/TransformControls.js";

export function createWorldGizmo(camera: Camera) {
	const controls = new TransformControls(camera);
	controls.setSpace("world");
	const negativeHeads: Object3D[] = [];
	controls.getHelper().traverse((node) => {
		if (
			!(node instanceof Mesh) ||
			!(node.geometry instanceof CylinderGeometry) ||
			node.geometry.parameters.radiusTop !== 0 ||
			!["X", "Y", "Z"].includes(node.name)
		)
			return;
		node.geometry.computeBoundingBox();
		const center = node.geometry.boundingBox!.getCenter(new Vector3());
		const axis = node.name.toLowerCase() as "x" | "y" | "z";
		if (center[axis] < 0) negativeHeads.push(node);
	});
	// Use conventional positive-only arrows instead of the newer bidirectional heads.
	negativeHeads.forEach((head) => {
		head.removeFromParent();
	});
	// Softer, slightly dimmed axis colors; the hovered axis lights up fully.
	controls.setColors("#f07178", "#6cc98f", "#6b93f0", "#f5b83d");
	const lib = (
		controls as unknown as {
			_gizmo: { materialLib: Record<string, { opacity: number }> };
		}
	)._gizmo.materialLib;
	for (const key of ["xAxis", "yAxis", "zAxis"]) lib[key].opacity = 0.8;
	for (const key of ["xAxisTransparent", "yAxisTransparent", "zAxisTransparent"])
		lib[key].opacity = 0.3;
	return controls;
}
