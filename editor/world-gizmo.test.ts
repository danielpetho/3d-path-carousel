import { describe, expect, it } from "vitest";
import {
	CylinderGeometry,
	Group,
	Mesh,
	PerspectiveCamera,
	Scene,
	Vector3,
} from "three";
import { createWorldGizmo } from "./world-gizmo";

describe("world-axis gizmo", () => {
	it("keeps each arrow on its positive axis from either side of the scene", () => {
		const camera = new PerspectiveCamera(44, 1, 0.1, 1000);
		const controls = createWorldGizmo(camera);
		const object = new Group();
		const scene = new Scene();
		scene.add(object);
		controls.attach(object);
		scene.add(controls.getHelper());
		for (const position of [
			[8, 6, 8],
			[-8, 6, -8],
		]) {
			camera.position.set(position[0], position[1], position[2]);
			camera.lookAt(0, 0, 0);
			camera.updateMatrixWorld();
			scene.updateMatrixWorld(true);
			const arrows: Mesh[] = [];
			controls.getHelper().traverse((node) => {
				if (
					node instanceof Mesh &&
					node.geometry instanceof CylinderGeometry &&
					node.geometry.parameters.radiusTop === 0 &&
					["X", "Y", "Z"].includes(node.name)
				)
					arrows.push(node);
			});
			expect(arrows).toHaveLength(3);
			for (const arrow of arrows) {
				arrow.geometry.computeBoundingBox();
				const center = arrow.geometry.boundingBox!.getCenter(new Vector3());
				const axis = arrow.name.toLowerCase() as "x" | "y" | "z";
				expect(center[axis]).toBeGreaterThan(0);
				expect(arrow.scale[axis]).toBeGreaterThan(0);
			}
		}
	});
});
