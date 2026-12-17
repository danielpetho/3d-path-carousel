import { Billboard, Grid, Line } from "@react-three/drei";
import { type ThreeEvent, useThree } from "@react-three/fiber";
import { type ComponentProps, useEffect, useRef, useState } from "react";
import { type Group, Plane, Vector3 } from "three";
import type { Tool } from "@/components/toolbar";
import { AxisLines } from "./axis-lines";
import { BoxSelection } from "./box-selection";
import { PenTool } from "./pen-tool";
import { type BezierPoint, type Selection, translateSelection } from "./path";
import { WorldTransformControls } from "./world-transform-controls";

type Props = {
	points: BezierPoint[];
	selection: Selection | null;
	selections: Selection[];
	onBoxSelect: (points: Selection[], toggle: boolean) => void;
	onSelect: (selection: Selection | null) => void;
	onChange: (points: BezierPoint[]) => void;
	onDragStart: () => void;
	onDragEnd: () => void;
	tool: Tool;
	pen: Omit<ComponentProps<typeof PenTool>, "points" | "loop" | "snap">;
	linked: boolean;
	snap: boolean;
	loop: boolean;
};

export function PathEditor({
	points,
	selection,
	selections,
	onBoxSelect,
	onSelect,
	onChange,
	onDragStart,
	onDragEnd,
	tool,
	pen,
	linked,
	snap,
	loop,
}: Props) {
	const target = useRef<Group>(null!);
	const { camera, controls } = useThree();
	const orbit = controls as unknown as { enabled: boolean } | null;
	const [dragging, setDragging] = useState(false);
	const drag = useRef<{
		selection: Selection;
		selections: Selection[];
		origin: Vector3;
		plane: Plane;
		offset: Vector3;
		points: BezierPoint[];
	} | null>(null);
	const finishDrag = (event: ThreeEvent<PointerEvent>) => {
		if (!drag.current) return;
		event.stopPropagation();
		// The editor only exists in debug, where orbit navigation is always on between drags.
		if (orbit) orbit.enabled = true;
		drag.current = null;
		onDragEnd();
		setDragging(false);
		(event.target as Element).releasePointerCapture(event.pointerId);
	};
	useEffect(
		() => () => {
			if (drag.current && orbit) orbit.enabled = true;
		},
		[orbit],
	);
	const selected = selection && points[selection.index]?.[selection.part];
	const transformStart = useRef<{
		points: BezierPoint[];
		origin: Vector3;
	} | null>(null);
	return (
		<>
			{tool === "move" && (
				<BoxSelection points={points} loop={loop} onBoxSelect={onBoxSelect} />
			)}
			{tool === "pen" && !dragging && (
				<PenTool points={points} loop={loop} snap={snap} {...pen} />
			)}
			<Grid
				position={[0, -2.8, 0]}
				infiniteGrid
				followCamera
				fadeDistance={100}
				fadeFrom={1}
				fadeStrength={2}
				cellSize={1}
				sectionSize={5}
				cellColor="#e0e0e0"
				sectionColor="#bdbdbd"
				cellThickness={0.5}
				sectionThickness={0.8}
			/>
			<AxisLines y={-2.79} fadeDistance={100} fadeStrength={2} />
			{points.map((p, index) => (
				<group key={index}>
					<Line
						points={[
							...(loop || index > 0 ? [p.incoming] : []),
							p.anchor,
							...(loop || index < points.length - 1 ? [p.outgoing] : []),
						]}
						color="#b3b3b3"
						fog
						lineWidth={1}
						depthTest={false}
					/>
					{(["anchor", "incoming", "outgoing"] as const)
						.filter(
							(part) =>
								loop ||
								((part !== "incoming" || index > 0) &&
									(part !== "outgoing" || index < points.length - 1)),
						)
						.map((part) => (
							<Billboard key={part} position={p[part]}>
								<mesh
									renderOrder={1000}
									onPointerDown={(event) => {
										// The hand tool pans the camera even over points.
										if (event.button !== 0 || tool === "hand") return;
										event.stopPropagation();
										const selectedGroup = selections.some(
											(s) => s.index === index && s.part === part,
										)
											? selections
											: [{ index, part }];
										if (selectedGroup !== selections) onSelect({ index, part });
										onDragStart();
										const plane = new Plane().setFromNormalAndCoplanarPoint(
											camera.getWorldDirection(new Vector3()),
											p[part],
										);
										const hit = event.ray.intersectPlane(plane, new Vector3());
										if (!hit) return;
										drag.current = {
											selection: { index, part },
											selections: selectedGroup,
											origin: p[part].clone(),
											plane,
											offset: p[part].clone().sub(hit),
											points,
										};
										if (orbit) orbit.enabled = false;
										setDragging(true);
										(event.target as Element).setPointerCapture(
											event.pointerId,
										);
									}}
									onPointerMove={(event) => {
										if (!drag.current) return;
										event.stopPropagation();
										const hit = event.ray.intersectPlane(
											drag.current.plane,
											new Vector3(),
										);
										if (!hit) return;
										hit.add(drag.current.offset);
										if (snap) {
											hit.x = Math.round(hit.x * 4) / 4;
											hit.y = Math.round(hit.y * 4) / 4;
											hit.z = Math.round(hit.z * 4) / 4;
										}
										onChange(
											translateSelection(
												drag.current.points,
												drag.current.selections,
												hit.sub(drag.current.origin),
												linked,
											),
										);
									}}
									onPointerUp={finishDrag}
									onPointerCancel={finishDrag}
								>
									{part === "anchor" ? (
										<circleGeometry args={[0.105, 32]} />
									) : (
										<planeGeometry args={[0.16, 0.16]} />
									)}
									<meshBasicMaterial
										color={
											selections.some(
												(s) => s.index === index && s.part === part,
											)
												? "#ffffff"
												: "#0d99ff"
										}
										depthTest={false}
										depthWrite={false}
										toneMapped={false}
										transparent
										opacity={1}
										fog={false}
									/>
									<mesh
										position={[0, 0, 0.001]}
										renderOrder={1001}
										raycast={() => {}}
									>
										{part === "anchor" ? (
											<circleGeometry args={[0.075, 32]} />
										) : (
											<planeGeometry args={[0.108, 0.108]} />
										)}
										<meshBasicMaterial
											color={
												selections.some(
													(s) => s.index === index && s.part === part,
												)
													? "#0d99ff"
													: "#ffffff"
											}
											depthTest={false}
											depthWrite={false}
											toneMapped={false}
											transparent
											opacity={1}
											fog={false}
										/>
									</mesh>
								</mesh>
							</Billboard>
						))}
				</group>
			))}
			{tool === "move" && selected && selection && (
				<>
					<group ref={target} position={selected.clone()} />
					<WorldTransformControls
						object={target}
						snap={snap}
						suspended={dragging}
						onDragStart={() => {
							onDragStart();
							transformStart.current = {
								points,
								origin: target.current.position.clone(),
							};
						}}
						onDragEnd={() => {
							onDragEnd();
							transformStart.current = null;
						}}
						onObjectChange={() => {
							const start = transformStart.current;
							if (target.current && start)
								onChange(
									translateSelection(
										start.points,
										selections,
										target.current.position.clone().sub(start.origin),
										linked,
									),
								);
						}}
					/>
				</>
			)}
		</>
	);
}
