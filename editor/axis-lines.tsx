import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { Color, DoubleSide, type Mesh, ShaderMaterial, Vector3 } from "three";

type AxisLinesProps = {
	y: number;
	color?: string;
	thickness?: number;
	// Match the Grid's fade so the axes disappear in step with it.
	fadeDistance?: number;
	fadeStrength?: number;
};

// World X and Z axes drawn on the ground plane, using the same screen-space
// line and distance-fade technique as drei's Grid.
export function AxisLines({
	y,
	color = "#a3a3a3",
	thickness = 1,
	fadeDistance = 100,
	fadeStrength = 2,
}: AxisLinesProps) {
	const mesh = useRef<Mesh>(null);
	const material = useMemo(
		() =>
			new ShaderMaterial({
				transparent: true,
				depthWrite: false,
				side: DoubleSide,
				uniforms: {
					lineColor: { value: new Color(color) },
					thickness: { value: thickness },
					fadeDistance: { value: fadeDistance },
					fadeStrength: { value: fadeStrength },
					cameraOnPlane: { value: new Vector3() },
				},
				vertexShader: /* glsl */ `
					varying vec3 worldPosition;
					void main() {
						worldPosition = (modelMatrix * vec4(position, 1.0)).xyz;
						gl_Position = projectionMatrix * viewMatrix * vec4(worldPosition, 1.0);
					}
				`,
				fragmentShader: /* glsl */ `
					uniform vec3 lineColor;
					uniform float thickness;
					uniform float fadeDistance;
					uniform float fadeStrength;
					uniform vec3 cameraOnPlane;
					varying vec3 worldPosition;
					void main() {
						float alongX = abs(worldPosition.z) / fwidth(worldPosition.z);
						float alongZ = abs(worldPosition.x) / fwidth(worldPosition.x);
						float line = 1.0 - min(min(alongX, alongZ) + 1.0 - thickness, 1.0);
						float fade = 1.0 - min(distance(cameraOnPlane, worldPosition) / fadeDistance, 1.0);
						gl_FragColor = vec4(lineColor, line * pow(fade, fadeStrength));
						if (gl_FragColor.a <= 0.0) discard;
						#include <tonemapping_fragment>
						#include <colorspace_fragment>
					}
				`,
			}),
		[color, thickness, fadeDistance, fadeStrength],
	);

	useEffect(() => () => material.dispose(), [material]);

	useFrame(({ camera }) => {
		if (!mesh.current) return;
		// Keep the quad centered under the camera; the fade hides its edges.
		mesh.current.position.set(camera.position.x, y, camera.position.z);
		material.uniforms.cameraOnPlane.value.set(
			camera.position.x,
			y,
			camera.position.z,
		);
	});

	return (
		<mesh ref={mesh} rotation-x={-Math.PI / 2} renderOrder={1}>
			<planeGeometry args={[fadeDistance * 2, fadeDistance * 2]} />
			<primitive object={material} attach="material" />
		</mesh>
	);
}
