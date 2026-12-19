import { Billboard, Grid, Line } from "@react-three/drei";
import { type ThreeEvent, useThree } from "@react-three/fiber";
import { type ComponentProps, useEffect, useRef, useState } from "react";
import { type Group, Plane, Vector3 } from "three";
import { AxisLines } from "./axis-lines";
import { BoxSelection } from "./box-selection";
import { PenTool } from "./pen-tool";
import {
	type BezierPoint,
	isPartShown,
	type Selection,
	type Tool,
	translateSelection,
} from "./path";
import { WorldTransformControls } from "./world-transform-controls";

type Props = {
	points: BezierPoint[];
	selection: Selection | null;
	selections: Selection[];
	onSelectionsChange: (selections: Selection[]) => void;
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
	onSelectionsChange,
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
	const { camera, controls, gl } = useThree();
	// The point under the pointer, as "index:part".
	const [hovered, setHovered] = useState<string | null>(null);
	const grabbable = tool !== "hand" && tool !== "orbit";
	useEffect(() => {
		const canvas = gl.domElement;
		canvas.style.cursor = hovered && grabbable ? "pointer" : "";
		return () => {
			canvas.style.cursor = "";
		};
	}, [gl, hovered, grabbable]);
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
	// The gizmo sits at the center of everything selected.
	const selectedParts = selections
		.map((s) => points[s.index]?.[s.part])
		.filter((v): v is Vector3 => !!v);
	const selected =
		selectedParts.length > 0
			? selectedParts
					.reduce((sum, v) => sum.add(v), new Vector3())
					.divideScalar(selectedParts.length)
			: null;
	const penEnd = tool === "pen" ? pen.end : null;
	const shown = (index: number, part: Selection["part"]) =>
		isPartShown(points, loop, index, part, penEnd);
	const transformStart = useRef<{
		points: BezierPoint[];
		origin: Vector3;
	} | null>(null);
	return (
		<>
			{tool === "move" && (
				<BoxSelection
					points={points}
					selections={selections}
					onSelectionsChange={onSelectionsChange}
				/>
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
							...(shown(index, "incoming") ? [p.incoming] : []),
							p.anchor,
							...(shown(index, "outgoing") ? [p.outgoing] : []),
						]}
						color="#b3b3b3"
						fog
						lineWidth={1}
						depthTest={false}
					/>
					{(["anchor", "incoming", "outgoing"] as const)
						.filter((part) => shown(index, part))
						.map((part) => {
							const key = `${index}:${part}`;
							const isSelected = selections.some(
								(s) => s.index === index && s.part === part,
							);
							const isHovered = hovered === key && grabbable;
							return (
							<Billboard key={part} position={p[part]}>
								{/* An invisible, larger hit area so points are easy to grab. */}
								<mesh
									renderOrder={1000}
									onPointerOver={(event) => {
										event.stopPropagation();
										setHovered(key);
									}}
									onPointerOut={() =>
										setHovered((current) => (current === key ? null : current))
									}
									onPointerDown={(event) => {
										// The borrowed hand and orbit tools move the camera even over points.
										if (event.button !== 0 || tool === "hand" || tool === "orbit")
											return;
										event.stopPropagation();
										// Shift-click toggles the point in the selection, as in Figma.
										if (event.shiftKey && tool === "move") {
											const has = selections.some(
												(s) => s.index === index && s.part === part,
											);
											onSelectionsChange(
												has
													? selections.filter(
															(s) => s.index !== index || s.part !== part,
														)
													: [...selections, { index, part }],
											);
											return;
										}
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
									<circleGeometry args={[part === "anchor" ? 0.45 : 0.36, 24]} />
									<meshBasicMaterial
										colorWrite={false}
										depthTest={false}
										depthWrite={false}
										transparent
										opacity={0}
									/>
									{/* Hover grows the point a little and tints its white center. */}
									<group scale={isHovered ? 1.2 : 1}>
										<mesh renderOrder={1001} raycast={() => {}}>
											{part === "anchor" ? (
												<circleGeometry args={[0.105, 32]} />
											) : (
												<planeGeometry args={[0.16, 0.16]} />
											)}
											<meshBasicMaterial
												color={isSelected ? "#ffffff" : "#0d99ff"}
												depthTest={false}
												depthWrite={false}
												toneMapped={false}
												transparent
												fog={false}
											/>
										</mesh>
										<mesh
											position={[0, 0, 0.001]}
											renderOrder={1002}
											raycast={() => {}}
										>
											{part === "anchor" ? (
												<circleGeometry args={[0.075, 32]} />
											) : (
												<planeGeometry args={[0.108, 0.108]} />
											)}
											<meshBasicMaterial
												color={
													isSelected
														? "#0d99ff"
														: isHovered
															? "#b8e0ff"
															: "#ffffff"
												}
												depthTest={false}
												depthWrite={false}
												toneMapped={false}
												transparent
												fog={false}
											/>
										</mesh>
									</group>
								</mesh>
							</Billboard>
							);
						})}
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
