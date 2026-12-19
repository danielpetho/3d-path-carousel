"use client";

/**
 * <PathCarouselEditor>: the carousel plus a 3D path editor, for development.
 * Path Marquee by Daniel Petho — https://x.com/nonzeroexitcode
 *
 * Press D to fly into the editor and D again to leave. Drag anchors and handles
 * (or box-select several and use the gizmo), draw with the pen, close the path
 * by clicking its first point, and undo with Cmd/Ctrl+Z. Edits are saved in
 * localStorage; "Copy path" copies `{ loop, path }` to paste back into code.
 *
 * It renders the same scene as <PathCarousel> and takes the same props, so it
 * can stand in for it while you design and be swapped back for production.
 */

import { Line } from "@react-three/drei";
import { Canvas, useThree } from "@react-three/fiber";
import {
	type ComponentProps,
	type CSSProperties,
	type ReactNode,
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { flushSync } from "react-dom";
import { Box3, Vector3 } from "three";
import {
	CarouselScene,
	DEFAULT_OPTIONS,
	FitCamera,
	type PathCarouselProps,
	type PathPoint,
	samplePath,
	type Vec3,
} from "@/path-carousel/path-carousel";
import { type CameraView, CarouselCamera } from "./camera";
import { PresentationCameraMarker } from "./camera-marker";
import { PathEditor } from "./editor";
import {
	type BezierPoint,
	buildPath,
	clonePoints,
	type Selection,
	splitSegment,
	type Tool,
} from "./path";
import type { PenEnd } from "./pen-tool";

export type PathCarouselEditorProps = PathCarouselProps & {
	/** Where edits are saved between reloads; `false` turns saving off. */
	storageKey?: string | false;
	/** Open in the editor instead of the presentation view. */
	defaultEditing?: boolean;
	/** Called with every edit, e.g. to write the path somewhere yourself. */
	onPathChange?: (path: PathPoint[], loop: boolean) => void;
};

const toBezier = (path: PathPoint[]): BezierPoint[] =>
	path.map((p) => ({
		anchor: new Vector3(...p.anchor),
		incoming: new Vector3(...p.incoming),
		outgoing: new Vector3(...p.outgoing),
	}));

const round = (v: Vector3) =>
	v.toArray().map((n) => Math.round(n * 1000) / 1000) as Vec3;

const toPath = (points: BezierPoint[]): PathPoint[] =>
	points.map((p) => ({
		anchor: round(p.anchor),
		incoming: round(p.incoming),
		outgoing: round(p.outgoing),
	}));

function isVec3(value: unknown): value is Vec3 {
	return (
		Array.isArray(value) &&
		value.length === 3 &&
		value.every((n) => typeof n === "number" && Number.isFinite(n))
	);
}

function readSaved(key: string, source: string) {
	try {
		const saved = JSON.parse(localStorage.getItem(key) ?? "null");
		// Edits belong to the path they started from: a new path in code wins.
		if (!saved || saved.source !== source || !Array.isArray(saved.path))
			return null;
		const path = saved.path as PathPoint[];
		if (
			path.length < 2 ||
			!path.every(
				(p) => isVec3(p?.anchor) && isVec3(p?.incoming) && isVec3(p?.outgoing),
			)
		)
			return null;
		return { path, loop: saved.loop === true };
	} catch {
		return null;
	}
}

/** Frames the path from the same side as the presentation camera, a little higher. */
function editorViewFor(points: BezierPoint[], presentation: CameraView) {
	const box = new Box3();
	for (const p of points) box.expandByPoint(p.anchor);
	const center = box.getCenter(new Vector3());
	const radius = Math.max(4, box.getSize(new Vector3()).length() / 2);
	const direction = new Vector3(...presentation.position)
		.sub(new Vector3(...presentation.target))
		.normalize()
		.add(new Vector3(0.9, 0.6, 0))
		.normalize();
	return {
		position: round(center.clone().addScaledVector(direction, radius * 3)),
		target: round(center),
	};
}

/** Narrow screens pull the camera back so the path stays in view. */
function FitZoom() {
	const { camera, size } = useThree();
	useEffect(() => {
		camera.zoom = Math.min(1, size.width / size.height / 1.35);
		camera.updateProjectionMatrix();
	}, [camera, size.width, size.height]);
	return null;
}

export function PathCarouselEditor({
	path,
	loop: initialLoop = false,
	images,
	camera = { position: [0, 3, 16], target: [0, 0, 0], fov: 44 },
	onIntroStart,
	className,
	style,
	storageKey = "path-carousel-editor",
	defaultEditing = false,
	onPathChange,
	...overrides
}: PathCarouselEditorProps) {
	const options = { ...DEFAULT_OPTIONS, ...overrides };
	const presentation: CameraView = {
		position: camera.position,
		target: camera.target ?? [0, 0, 0],
	};
	const fov = camera.fov ?? 44;
	const source = JSON.stringify({ path, loop: initialLoop });

	const [points, setPoints] = useState(() => toBezier(path));
	const [loop, setLoop] = useState(initialLoop);
	const [restored, setRestored] = useState(false);
	const [editing, setEditing] = useState(defaultEditing);
	const [tool, setTool] = useState<Tool>("move");
	const [snap, setSnap] = useState(false);
	const [showCards, setShowCards] = useState(false);
	const [help, setHelp] = useState(false);
	const [copied, setCopied] = useState(false);
	const [selections, setSelections] = useState<Selection[]>([]);
	const [resetKey, setResetKey] = useState(0);
	const [grabbing, setGrabbing] = useState(false);
	const selection = selections.at(-1) ?? null;
	const setSelection = (next: Selection | null) =>
		setSelections(next ? [next] : []);
	const history = useRef<{ points: BezierPoint[]; loop: boolean }[]>([]);
	// Holding Space borrows the hand tool and Option borrows orbit, like Figma.
	const held = useRef<{ key: "Space" | "Alt"; from: Tool } | null>(null);
	const editorView = useMemo(
		() => editorViewFor(toBezier(path), presentation),
		// biome-ignore lint/correctness/useExhaustiveDependencies: keyed by value.
		[source, JSON.stringify(presentation)],
	);

	// Load saved edits after mount, so server and client render the same thing.
	useEffect(() => {
		const saved = storageKey ? readSaved(storageKey, source) : null;
		setPoints(toBezier(saved?.path ?? path));
		setLoop(saved?.loop ?? initialLoop);
		history.current = [];
		setSelections([]);
		setRestored(true);
		// biome-ignore lint/correctness/useExhaustiveDependencies: keyed by value.
	}, [storageKey, source]);

	const serialized = useMemo(
		() => JSON.stringify({ loop, path: toPath(points) }),
		[points, loop],
	);
	const latestChange = useRef(onPathChange);
	latestChange.current = onPathChange;
	useEffect(() => {
		if (!restored) return;
		const { path: next, loop: nextLoop } = JSON.parse(serialized);
		latestChange.current?.(next, nextLoop);
		if (!storageKey) return;
		try {
			localStorage.setItem(
				storageKey,
				JSON.stringify({ source, loop: nextLoop, path: next }),
			);
		} catch {
			// Private mode or a full quota: editing still works, it just won't persist.
		}
	}, [restored, serialized, storageKey, source]);

	const samples = useMemo(
		() => samplePath(buildPath(points, loop)),
		[points, loop],
	);

	// Point drags render synchronously so the curve stays under the cursor.
	const updatePoints = useCallback(
		(next: BezierPoint[]) => flushSync(() => setPoints(next)),
		[],
	);
	const remember = () => {
		history.current.push({ points: clonePoints(points), loop });
		if (history.current.length > 80) history.current.shift();
	};
	const undo = () => {
		const previous = history.current.pop();
		if (!previous) return;
		setPoints(previous.points);
		setLoop(previous.loop);
		setSelection(null);
	};
	const resetPath = () => {
		remember();
		setPoints(toBezier(path));
		setLoop(initialLoop);
		setSelection(null);
		setTool("move");
		setResetKey((key) => key + 1);
	};
	const remove = () => {
		if (!selection) return;
		const indices = new Set(selections.map((s) => s.index));
		if (points.length - indices.size < (loop ? 3 : 2)) return;
		remember();
		setPoints(points.filter((_, index) => !indices.has(index)));
		setSelection(null);
	};
	const insert = (index: number, t: number) => {
		remember();
		setPoints(splitSegment(points, index, t));
		setSelection({ index: index + 1, part: "anchor" });
	};
	const penAdd = (end: PenEnd, anchor: Vector3) => {
		remember();
		const point = {
			anchor: anchor.clone(),
			incoming: anchor.clone(),
			outgoing: anchor.clone(),
		};
		const current = clonePoints(points);
		const next = end === "end" ? [...current, point] : [point, ...current];
		setPoints(next);
		setSelection({
			index: end === "end" ? next.length - 1 : 0,
			part: "anchor",
		});
	};
	const penPull = (end: PenEnd, anchor: Vector3, handle: Vector3) => {
		setPoints((current) => {
			const next = clonePoints(current);
			const p = end === "end" ? next[next.length - 1] : next[0];
			// The drag points along the drawing direction, which runs backwards at the start.
			const ahead = handle.clone();
			const behind = anchor.clone().multiplyScalar(2).sub(handle);
			p.outgoing.copy(end === "end" ? ahead : behind);
			p.incoming.copy(end === "end" ? behind : ahead);
			return next;
		});
	};
	const closePath = () => {
		remember();
		setLoop(true);
		setTool("move");
	};
	const copyPath = async () => {
		try {
			await navigator.clipboard.writeText(
				JSON.stringify(JSON.parse(serialized), null, 2),
			);
			setCopied(true);
			setTimeout(() => setCopied(false), 1400);
		} catch {
			window.prompt("Copy the path:", serialized);
		}
	};
	// The pen continues from the first point when it is selected, else from the last.
	const penEnd: PenEnd =
		!loop && selection?.index === 0 && points.length > 1 ? "start" : "end";

	useEffect(() => {
		if (!grabbing) return;
		const release = () => setGrabbing(false);
		window.addEventListener("pointerup", release);
		window.addEventListener("pointercancel", release);
		return () => {
			window.removeEventListener("pointerup", release);
			window.removeEventListener("pointercancel", release);
		};
	}, [grabbing]);

	useEffect(() => {
		const plain = (event: KeyboardEvent) =>
			!event.metaKey && !event.ctrlKey && !event.altKey;
		const onKeyDown = (event: KeyboardEvent) => {
			const target = event.target;
			if (
				target instanceof HTMLElement &&
				(target.matches("input, textarea, select") || target.isContentEditable)
			)
				return;
			const key = event.key.toLowerCase();
			if (key === "d" && plain(event) && !event.shiftKey) {
				event.preventDefault();
				setEditing((open) => !open);
				return;
			}
			if (!editing) return;
			const holdKey =
				event.code === "Space" ? "Space" : event.key === "Alt" ? "Alt" : null;
			if (holdKey) {
				event.preventDefault();
				if (event.repeat || held.current?.key === holdKey) return;
				held.current = { key: holdKey, from: held.current?.from ?? tool };
				setTool(holdKey === "Space" ? "hand" : "orbit");
				return;
			}
			if (event.key === "?") {
				event.preventDefault();
				setHelp((open) => !open);
			} else if ((event.metaKey || event.ctrlKey) && key === "a") {
				event.preventDefault();
				setSelections(
					points.flatMap((_, index) =>
						(["anchor", "incoming", "outgoing"] as const)
							.filter(
								(part) =>
									loop ||
									((part !== "incoming" || index > 0) &&
										(part !== "outgoing" || index < points.length - 1)),
							)
							.map((part) => ({ index, part })),
					),
				);
			} else if ((event.metaKey || event.ctrlKey) && key === "z") {
				event.preventDefault();
				if (!event.shiftKey) undo();
			} else if (event.key === "Delete" || event.key === "Backspace") {
				event.preventDefault();
				remove();
			} else if (plain(event) && (key === "v" || key === "p")) {
				event.preventDefault();
				held.current = null;
				setTool(key === "p" ? "pen" : "move");
			} else if (plain(event) && key === "r") {
				event.preventDefault();
				setResetKey((k) => k + 1);
			} else if (plain(event) && key === "g") {
				event.preventDefault();
				setSnap((on) => !on);
			} else if (plain(event) && key === "c") {
				event.preventDefault();
				setShowCards((on) => !on);
			} else if (
				tool === "pen" &&
				(event.key === "Escape" || event.key === "Enter")
			) {
				setTool("move");
			} else if (event.key === "Escape") {
				if (help) setHelp(false);
				else setSelection(null);
			}
		};
		const release = () => {
			if (!held.current) return;
			setTool(held.current.from);
			held.current = null;
		};
		const onKeyUp = (event: KeyboardEvent) => {
			const key =
				event.code === "Space" ? "Space" : event.key === "Alt" ? "Alt" : null;
			if (!key || held.current?.key !== key) return;
			// Space keyup would also click a focused toolbar button.
			if (key === "Space") event.preventDefault();
			release();
		};
		// A key released while the window is in the background never sends keyup.
		window.addEventListener("keydown", onKeyDown, { capture: true });
		window.addEventListener("keyup", onKeyUp);
		window.addEventListener("blur", release);
		return () => {
			window.removeEventListener("keydown", onKeyDown, { capture: true });
			window.removeEventListener("keyup", onKeyUp);
			window.removeEventListener("blur", release);
		};
	});

	const editor: ComponentProps<typeof PathEditor> = {
		points,
		selection,
		selections,
		onSelectionsChange: setSelections,
		onSelect: setSelection,
		onChange: updatePoints,
		onDragStart: remember,
		onDragEnd: () => {},
		tool,
		pen: {
			end: penEnd,
			onInsert: insert,
			onAdd: penAdd,
			onPull: penPull,
			onPullEnd: () => {},
			onClose: closePath,
		},
		linked: true,
		snap,
		loop,
	};
	const transitioning = useRef(false);
	const handTool = editing && (tool === "hand" || tool === "orbit");

	return (
		<div
			className={className}
			style={{
				position: "relative",
				width: "100%",
				height: "100%",
				overflow: "hidden",
				...style,
			}}
		>
			<style>{CSS}</style>
			<div
				onPointerDown={(event) => {
					if (event.button === 0) setGrabbing(true);
				}}
				style={{
					position: "absolute",
					inset: 0,
					touchAction: editing ? "none" : undefined,
					cursor: handTool ? (grabbing ? "grabbing" : "grab") : undefined,
				}}
			>
				{restored && (
					<Canvas
						onPointerMissed={(event) => {
							if (!event.shiftKey) setSelection(null);
						}}
						camera={{ position: camera.position, fov }}
						dpr={[1, 2]}
						gl={{ antialias: true }}
						fallback={null}
					>
						<FitZoom />
						<CarouselScene
							samples={samples}
							images={images}
							options={options}
							paused={editing}
							interactive={!editing}
							showCards={!editing || showCards}
							onIntroStart={onIntroStart}
						/>
						{editing && (
							<Line
								points={samples.points}
								color="#a3a3a3"
								fog
								lineWidth={1}
							/>
						)}
						{editing && <PathEditor {...editor} />}
						<PresentationCameraMarker
							enabled={editing}
							transitioning={transitioning}
							view={presentation}
						/>
						<CarouselCamera
							debug={editing}
							transitioning={transitioning}
							tool={tool}
							resetKey={resetKey}
							presentation={presentation}
							editor={editorView}
						/>
					</Canvas>
				)}
			</div>

			{/* What the presentation camera sees, live. Drag its corner to resize. */}
			{restored && editing && (
				<aside className="pce-preview" aria-label="Preview">
					<Canvas
						camera={{ position: camera.position, fov }}
						dpr={[1, 1.5]}
						gl={{ antialias: true }}
					>
						<FitCamera target={presentation.target} />
						<CarouselScene
							samples={samples}
							images={images}
							options={options}
							skipIntro
						/>
					</Canvas>
				</aside>
			)}

			{editing && (
				<div className="pce-bar" role="toolbar" aria-label="Path editor">
					{help && <Shortcuts />}
					<div className="pce-row">
						<ToolButton
							label="Move"
							shortcut="V"
							pressed={(held.current?.from ?? tool) === "move"}
							onClick={() => setTool("move")}
						>
							{icons.move}
						</ToolButton>
						<ToolButton
							label="Pen"
							shortcut="P"
							pressed={(held.current?.from ?? tool) === "pen"}
							onClick={() => setTool("pen")}
						>
							{icons.pen}
						</ToolButton>
						<span className="pce-divider" />
						<ToolButton
							label="Snap to grid"
							shortcut="G"
							pressed={snap}
							onClick={() => setSnap((on) => !on)}
						>
							{icons.grid}
						</ToolButton>
						<ToolButton
							label="Show cards"
							shortcut="C"
							pressed={showCards}
							onClick={() => setShowCards((on) => !on)}
						>
							{icons.cards}
						</ToolButton>
						<span className="pce-divider" />
						<ToolButton label="Reset path" onClick={resetPath}>
							{icons.reset}
						</ToolButton>
						<ToolButton
							label="Keyboard shortcuts"
							shortcut="?"
							pressed={help}
							onClick={() => setHelp((open) => !open)}
						>
							{icons.help}
						</ToolButton>
						<ToolButton
							label={copied ? "Copied" : "Copy path"}
							onClick={copyPath}
						>
							{copied ? icons.check : icons.copy}
						</ToolButton>
						<button
							type="button"
							className="pce-done"
							onClick={() => setEditing(false)}
							aria-keyshortcuts="d"
						>
							Done
						</button>
					</div>
				</div>
			)}
		</div>
	);
}

function ToolButton({
	label,
	shortcut,
	pressed,
	onClick,
	children,
}: {
	label: string;
	shortcut?: string;
	pressed?: boolean;
	onClick: () => void;
	children: ReactNode;
}) {
	return (
		<button
			type="button"
			className="pce-button"
			aria-label={label}
			aria-pressed={pressed}
			aria-keyshortcuts={shortcut}
			title={shortcut ? `${label} (${shortcut})` : label}
			onClick={onClick}
		>
			{children}
		</button>
	);
}

const SHORTCUTS: [string, string][] = [
	["Open or close the editor", "D"],
	["Move tool", "V"],
	["Pen tool", "P"],
	["Finish drawing", "Esc / Enter"],
	["Close the path", "Click first point"],
	["Add a point on the curve", "Pen click"],
	["Select several", "Shift click / drag"],
	["Select all", "⌘ A"],
	["Delete selection", "⌫"],
	["Undo", "⌘ Z"],
	["Pan", "Hold Space / two fingers"],
	["Orbit", "Hold ⌥ / right drag"],
	["Zoom", "Scroll / pinch"],
	["Reset view", "R"],
	["Snap to grid", "G"],
	["Show cards", "C"],
];

function Shortcuts() {
	return (
		<dl className="pce-help">
			{SHORTCUTS.map(([label, keys]) => (
				<div key={label}>
					<dt>{label}</dt>
					<dd>{keys}</dd>
				</div>
			))}
		</dl>
	);
}

// Icons from the free Hugeicons set (MIT), inlined so the editor needs no icon package.
const svg = (children: ReactNode, style?: CSSProperties) => (
	<svg
		viewBox="0 0 24 24"
		width={style?.width ?? 18}
		height={style?.height ?? 18}
		fill="none"
		stroke="currentColor"
		strokeWidth="1.8"
		strokeLinecap="round"
		strokeLinejoin="round"
		aria-hidden="true"
		style={style}
	>
		{children}
	</svg>
);
const SMALL: CSSProperties = { width: 16, height: 16 };
// Reset turns counterclockwise.
const MIRROR: CSSProperties = { transform: "scaleX(-1)" };

const icons = {
	move: svg(<path d="M9.80282 4.62973L15.8364 6.99069C19.3164 8.35243 21.0564 9.03329 20.9987 10.1133C20.941 11.1934 19.1251 11.6886 15.4933 12.6791C14.412 12.974 13.8713 13.1215 13.4964 13.4963C13.1215 13.8712 12.9741 14.4119 12.6791 15.4933C11.6887 19.125 11.1934 20.9409 10.1134 20.9986C9.03335 21.0563 8.35249 19.3163 6.99075 15.8363L4.62979 9.80276C3.20411 6.15934 2.49127 4.33764 3.41448 3.41442C4.3377 2.49121 6.15941 3.20405 9.80282 4.62973Z" />),
	pen: svg(
		<>
			<path d="M9.5 14.5L2.5 21.5" />
			<path d="M10.5 14.5C10.5 15.0523 10.0523 15.5 9.5 15.5C8.94772 15.5 8.5 15.0523 8.5 14.5C8.5 13.9477 8.94772 13.5 9.5 13.5C10.0523 13.5 10.5 13.9477 10.5 14.5Z" />
			<path d="M18.5 12L16.7377 16.0281C15.8875 17.9715 15.4623 18.9432 14.6623 19.5664C13.8622 20.1896 12.816 20.364 10.7236 20.7127L3 22C2.44772 22 2 21.5523 2 21L3.28727 13.2764C3.636 11.184 3.81036 10.1378 4.43358 9.33773C5.0568 8.53765 6.02849 8.11254 7.97187 7.26231L12 5.5" />
			<path d="M18.3787 11.8787L12.1213 5.62132C11.7235 5.2235 11.5 4.68393 11.5 4.12132C11.5 2.94975 12.4497 2 13.6213 2C14.1839 2 14.7235 2.2235 15.1213 2.62132L21.3787 8.87868C21.7765 9.2765 22 9.81607 22 10.3787C22 11.5503 21.0503 12.5 19.8787 12.5C19.3161 12.5 18.7765 12.2765 18.3787 11.8787Z" />
		</>,
	),
	grid: svg(
		<>
			<path d="M13 3H11C7.22876 3 5.34315 3 4.17157 4.17157C3 5.34315 3 7.22876 3 11V13C3 16.7712 3 18.6569 4.17157 19.8284C5.34315 21 7.22876 21 11 21H13C16.7712 21 18.6569 21 19.8284 19.8284C21 18.6569 21 16.7712 21 13V11C21 7.22876 21 5.34315 19.8284 4.17157C18.6569 3 16.7712 3 13 3Z" />
			<path d="M9 3V21" />
			<path d="M15 3V21" />
			<path d="M21.0001 9L3.00014 9" />
			<path d="M21.0001 15L3.00014 15" />
		</>,
	),
	cards: svg(
		<>
			<circle cx="7.5" cy="7.5" r="1.5" />
			<path d="M2.5 12C2.5 7.52166 2.5 5.28249 3.89124 3.89124C5.28249 2.5 7.52166 2.5 12 2.5C16.4783 2.5 18.7175 2.5 20.1088 3.89124C21.5 5.28249 21.5 7.52166 21.5 12C21.5 16.4783 21.5 18.7175 20.1088 20.1088C18.7175 21.5 16.4783 21.5 12 21.5C7.52166 21.5 5.28249 21.5 3.89124 20.1088C2.5 18.7175 2.5 16.4783 2.5 12Z" />
			<path d="M5 21C9.37246 15.775 14.2741 8.88406 21.4975 13.5424" />
		</>,
	),
	reset: svg(
		<>
			<path d="M20.4879 15C19.2524 18.4956 15.9187 21 12 21C7.02943 21 3 16.9706 3 12C3 7.02943 7.02943 3 12 3C15.7292 3 18.9286 5.26806 20.2941 8.5" />
			<path d="M15 9H18C19.4142 9 20.1213 9 20.5607 8.56066C21 8.12132 21 7.41421 21 6V3" />
		</>, MIRROR,
	),
	help: svg(
		<>
			<circle cx="12" cy="12" r="10" />
			<path d="M9.5 9.5C9.5 8.11929 10.6193 7 12 7C13.3807 7 14.5 8.11929 14.5 9.5C14.5 10.3569 14.0689 11.1131 13.4117 11.5636C12.7283 12.0319 12 12.6716 12 13.5" />
			<path d="M12.125 16.75H12M12.25 16.75C12.25 16.8881 12.1381 17 12 17C11.8619 17 11.75 16.8881 11.75 16.75C11.75 16.6119 11.8619 16.5 12 16.5C12.1381 16.5 12.25 16.6119 12.25 16.75Z" />
		</>,
	),
	copy: svg(
		<>
			<path d="M7.5 14.5C7.5 11.2002 7.5 9.55025 8.52513 8.52513C9.55025 7.5 11.2002 7.5 14.5 7.5C17.7998 7.5 19.4497 7.5 20.4749 8.52513C21.5 9.55025 21.5 11.2002 21.5 14.5C21.5 17.7998 21.5 19.4497 20.4749 20.4749C19.4497 21.5 17.7998 21.5 14.5 21.5C11.2002 21.5 9.55025 21.5 8.52513 20.4749C7.5 19.4497 7.5 17.7998 7.5 14.5Z" />
			<path d="M7.5 16.5C6.10355 16.5 5.40533 16.5 4.84402 16.3036C3.83866 15.9518 3.0482 15.1613 2.69641 14.156C2.5 13.5947 2.5 12.8964 2.5 11.5V9.5C2.5 6.20017 2.5 4.55025 3.52513 3.52513C4.55025 2.5 6.20017 2.5 9.5 2.5H11.5C12.8964 2.5 13.5947 2.5 14.156 2.69641C15.1613 3.0482 15.9518 3.83866 16.3036 4.84402C16.5 5.40533 16.5 6.10355 16.5 7.5" />
		</>, SMALL,
	),
	check: svg(<path d="M5 14L8.5 17.5L19 6.5" />, SMALL),
};

// Plain CSS so the editor works with any styling setup. Prefixed to stay scoped.
const CSS = `
.pce-preview{position:absolute;top:16px;left:16px;z-index:2;width:clamp(200px,28vw,360px);height:clamp(130px,17.5vw,225px);min-width:160px;min-height:100px;resize:both;overflow:hidden;border-radius:12px;border:0.5px solid #d4d4d4;background:#fff}
.pce-bar{position:absolute;bottom:16px;left:50%;z-index:3;transform:translateX(-50%);display:flex;flex-direction:column;gap:2px;max-width:calc(100% - 24px);padding:3px;border-radius:11px;background:#1c1c1c;color:#f4f4f4;font:400 14px/1.2 ui-sans-serif,system-ui,sans-serif;box-shadow:0 4px 16px -4px rgba(0,0,0,.3)}
.pce-row{display:flex;align-items:center;gap:2px;overflow-x:auto}
.pce-button{display:grid;place-items:center;flex:none;width:32px;height:32px;border:0;border-radius:8px;background:transparent;color:#888;cursor:pointer;transition:background-color .15s,color .15s,scale .15s}
.pce-button:hover{background:rgba(255,255,255,.06);color:#f4f4f4}
.pce-button:active,.pce-button[aria-pressed=true]{background:#373636;color:#f4f4f4}
.pce-button:active,.pce-done:active{scale:.96}
.pce-button:focus-visible,.pce-done:focus-visible{outline:2px solid rgba(140,139,139,.5);outline-offset:-2px}
.pce-divider{flex:none;width:1px;height:20px;margin:0 4px;background:rgba(255,255,255,.1)}
.pce-done{flex:none;height:32px;margin-left:2px;padding:0 12px;border:0;border-radius:8px;background:#464343;color:#f4f4f4;font:inherit;cursor:pointer;transition:background-color .15s,scale .15s}
.pce-done:hover{background:#524f4f}
.pce-done:active{background:#5e5b5b}
.pce-help{margin:0;padding:6px 9px;max-height:min(360px,50vh);overflow:auto;font-size:13px}
.pce-help div{display:flex;justify-content:space-between;gap:24px;padding:7px 0;border-bottom:1px solid rgba(255,255,255,.08)}
.pce-help div:last-child{border-bottom:0}
.pce-help dt{color:#888}
.pce-help dd{margin:0;color:#d9d9d9;white-space:nowrap}
@media (prefers-reduced-motion: reduce){.pce-button,.pce-done{transition:none}}
`;
