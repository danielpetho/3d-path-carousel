import {
	BoxGeometry,
	type BufferGeometry,
	type Camera,
	CapsuleGeometry,
	CylinderGeometry,
	DoubleSide,
	ExtrudeGeometry,
	LatheGeometry,
	type Material,
	Mesh,
	OctahedronGeometry,
	type Object3D,
	Shape,
	SphereGeometry,
	Vector2,
	Vector3,
} from "three";
import { TransformControls } from "three/addons/controls/TransformControls.js";

type Axis = "x" | "y" | "z";

/** Turns a shape built along +Y to point along `axis`. */
function alongAxis(geometry: BufferGeometry, axis: Axis) {
	if (axis === "x") geometry.rotateZ(-Math.PI / 2);
	if (axis === "z") geometry.rotateX(Math.PI / 2);
	return geometry;
}

/**
 * A cone along +Y from its base at 0 to its tip at `length`, with a rounded
 * tip and a rounded base edge, so the arrowheads read soft instead of sharp.
 */
function roundedCone(
	radius: number,
	length: number,
	baseRound: number,
	tipRound: number,
) {
	const side = Math.hypot(radius, length);
	// Centers of the two fillets, each tangent to the slanted side.
	const baseX =
		(length * radius - radius * baseRound - baseRound * side) / length;
	const tipY = (length * radius - tipRound * side) / radius;
	const normal = Math.atan2(radius, length);
	const profile = [new Vector2(0, 0), new Vector2(baseX, 0)];
	const steps = 8;
	for (let i = 1; i <= steps; i++) {
		const a = -Math.PI / 2 + ((normal + Math.PI / 2) * i) / steps;
		profile.push(
			new Vector2(
				baseX + baseRound * Math.cos(a),
				baseRound + baseRound * Math.sin(a),
			),
		);
	}
	for (let i = 0; i <= steps; i++) {
		const a = normal + ((Math.PI / 2 - normal) * i) / steps;
		profile.push(
			new Vector2(tipRound * Math.cos(a), tipY + tipRound * Math.sin(a)),
		);
	}
	return new LatheGeometry(profile, 24);
}

/** A thin square plate with rounded corners in the XY plane, centered. */
function roundedPlate(size: number, corner: number, depth: number) {
	const h = size / 2;
	const shape = new Shape();
	shape.moveTo(-h + corner, -h);
	shape.lineTo(h - corner, -h);
	shape.quadraticCurveTo(h, -h, h, -h + corner);
	shape.lineTo(h, h - corner);
	shape.quadraticCurveTo(h, h, h - corner, h);
	shape.lineTo(-h + corner, h);
	shape.quadraticCurveTo(-h, h, -h, h - corner);
	shape.lineTo(-h, -h + corner);
	shape.quadraticCurveTo(-h, -h, -h + corner, -h);
	const geometry = new ExtrudeGeometry(shape, {
		depth,
		bevelEnabled: false,
		curveSegments: 8,
	});
	geometry.center();
	return geometry;
}

function swapGeometry(mesh: Mesh, geometry: BufferGeometry) {
	mesh.geometry.dispose();
	mesh.geometry = geometry;
	// Not every lathe and extrude face winds outward, so draw both sides.
	(mesh.material as Material).side = DoubleSide;
}

export function createWorldGizmo(camera: Camera) {
	const controls = new TransformControls(camera);
	controls.setSpace("world");
	const gizmo = (
		controls as unknown as { _gizmo: { gizmo: { translate: Object3D } } }
	)._gizmo;
	// Only the visible translate gizmo is reshaped; the invisible pickers that
	// catch the pointer keep their shapes.
	const meshes: Mesh[] = [];
	gizmo.gizmo.translate.traverse((node) => {
		if (node instanceof Mesh) meshes.push(node);
	});
	for (const node of meshes) {
		const geometry = node.geometry;
		geometry.computeBoundingBox();
		const box = geometry.boundingBox!;
		const center = box.getCenter(new Vector3());
		if (
			geometry instanceof CylinderGeometry &&
			["X", "Y", "Z"].includes(node.name)
		) {
			const axis = node.name.toLowerCase() as Axis;
			if (geometry.parameters.radiusTop === 0) {
				// Use conventional positive-only arrows instead of the newer bidirectional heads.
				if (center[axis] < 0) {
					node.removeFromParent();
					continue;
				}
				// A soft cone in place of the sharp one, its base where the old base was.
				const head = alongAxis(roundedCone(0.036, 0.105, 0.01, 0.013), axis);
				const base = new Vector3();
				base[axis] = box.min[axis];
				head.translate(base.x, base.y, base.z);
				swapGeometry(node, head);
				node.userData.arrowHead = true;
			} else {
				// The shaft: a capsule instead of a three-sided cylinder.
				const radius = 0.007;
				const shaft = new CapsuleGeometry(radius, 0.5 - radius * 2, 6, 12);
				shaft.translate(0, 0.25, 0);
				swapGeometry(node, alongAxis(shaft, axis));
			}
		} else if (
			geometry instanceof BoxGeometry &&
			["XY", "YZ", "XZ"].includes(node.name)
		) {
			// Plane handles: rounded squares instead of sharp boxes.
			const plate = roundedPlate(0.15, 0.035, 0.01);
			if (node.name === "YZ") plate.rotateY(Math.PI / 2);
			if (node.name === "XZ") plate.rotateX(Math.PI / 2);
			plate.translate(center.x, center.y, center.z);
			swapGeometry(node, plate);
		} else if (geometry instanceof OctahedronGeometry) {
			// The center handle: a ball instead of an octahedron.
			const ball = new SphereGeometry(0.075, 24, 16);
			ball.translate(center.x, center.y, center.z);
			swapGeometry(node, ball);
		}
	}
	// Bright, airy axis colors: coral red, mint green and electric blue; the hovered axis turns amber.
	controls.setColors("#ff5a6a", "#14e0b4", "#3a6cff", "#ffc24d");
	const lib = (
		controls as unknown as {
			_gizmo: { materialLib: Record<string, { opacity: number }> };
		}
	)._gizmo.materialLib;
	for (const key of ["xAxis", "yAxis", "zAxis"]) lib[key].opacity = 0.8;
	for (const key of [
		"xAxisTransparent",
		"yAxisTransparent",
		"zAxisTransparent",
	])
		lib[key].opacity = 0.3;
	return controls;
}
