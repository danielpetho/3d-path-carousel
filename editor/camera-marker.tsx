import { Line } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef, useLayoutEffect, type RefObject } from "react";
import {
	PerspectiveCamera,
	MathUtils,
	type Material,
	type Mesh,
	type Group,
} from "three";
import { type CameraView, PRESENTATION_CAMERA } from "./camera";

export function PresentationCameraMarker({
	transitioning,
	enabled,
	view = { position: PRESENTATION_CAMERA, target: [0, 0, 0] },
}: {
	enabled: boolean;
	/** The presentation camera to draw. */
	view?: CameraView;
	transitioning: RefObject<boolean>;
}) {
	const group = useRef<Group>(null!);
	const [x, y, z] = view.position;
	const [tx, ty, tz] = view.target;
	const markerPosition = useMemo(
		() => new PerspectiveCamera().position.set(x, y, z),
		[x, y, z],
	);

	const alpha = useRef(0);
	const materials = useRef<{ material: Material; opacity: number }[]>([]);
	useLayoutEffect(() => {
		materials.current = [];
		group.current?.traverse((child) => {
			const material = (child as Mesh).material;
			if (material)
				for (const entry of Array.isArray(material) ? material : [material])
					materials.current.push({ material: entry, opacity: entry.opacity });
		});
	}, []);
	useFrame(({ camera }, delta) => {
		if (!group.current) return;
		const near = camera.position.distanceToSquared(markerPosition) < 4;
		const target = enabled && !transitioning.current && !near ? 1 : 0;
		alpha.current = near ? 0 : MathUtils.damp(alpha.current, target, 12, delta);
		group.current.visible = alpha.current > 0.002;
		for (const entry of materials.current)
			entry.material.opacity = entry.opacity * alpha.current;
	});

	const orientation = useMemo(() => {
		const camera = new PerspectiveCamera();
		camera.position.set(x, y, z);
		camera.lookAt(tx, ty, tz);
		return camera.quaternion.clone();
	}, [x, y, z, tx, ty, tz]);
	return (
		<group
			ref={group}
			visible={false}
			position={markerPosition}
			quaternion={orientation}
		>
			<mesh>
				<boxGeometry args={[0.65, 0.42, 0.12]} />
				<meshBasicMaterial
					color="#d2d2d2"
					toneMapped={false}
					transparent
					opacity={0.65}
				/>
			</mesh>
			<Line
				points={[
					[0, 0, -0.06],
					[-0.65, -0.43, -1.6],
					[0.65, -0.43, -1.6],
					[0, 0, -0.06],
					[0.65, 0.43, -1.6],
					[-0.65, 0.43, -1.6],
					[0, 0, -0.06],
				]}
				color="#c8c8c8"
				transparent
				opacity={0.4}
				lineWidth={1}
			/>
			<Line
				points={[
					[-0.65, -0.43, -1.6],
					[-0.65, 0.43, -1.6],
					[0.65, 0.43, -1.6],
					[0.65, -0.43, -1.6],
				]}
				color="#c8c8c8"
				transparent
				opacity={0.4}
				lineWidth={1}
			/>
		</group>
	);
}
