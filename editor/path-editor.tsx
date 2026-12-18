"use client";

/**
 * <PathCarouselEditor>: the carousel plus a 3D path editor, for development.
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

const svg = (children: ReactNode, style?: CSSProperties) => (
	<svg
		viewBox="0 0 24 24"
		width="18"
		height="18"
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

const icons = {
	move: svg(<path d="M5 3.5 19 10l-6.2 1.9L10.5 18z" />),
	pen: svg(
		<>
			<path d="M12 3 5.5 9.5 4 20l10.5-1.5L21 12z" />
			<path d="m4 20 6-6" />
			<circle cx="11.5" cy="12.5" r="1.5" />
		</>,
	),
	grid: svg(
		<>
			<path d="M4 9h16M4 15h16M9 4v16M15 4v16" />
		</>,
	),
	cards: svg(
		<>
			<rect x="3" y="6" width="11" height="12" rx="1.5" />
			<path d="M17 7.5v9M20.5 9v6" />
		</>,
	),
	reset: svg(
		<>
			<path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1L3.5 8.5" />
			<path d="M3.5 3.5v5h5" />
		</>,
	),
	help: svg(
		<>
			<circle cx="12" cy="12" r="9" />
			<path d="M9.4 9.3a2.7 2.7 0 0 1 5.2 1c0 1.8-2.6 2.3-2.6 3.7" />
			<path d="M12 17.2h.01" />
		</>,
	),
	copy: svg(
		<>
			<rect x="8.5" y="8.5" width="12" height="12" rx="2.5" />
			<path d="M15.5 8.5V6A2.5 2.5 0 0 0 13 3.5H6A2.5 2.5 0 0 0 3.5 6v7A2.5 2.5 0 0 0 6 15.5h2.5" />
		</>,
	),
	check: svg(<path d="m5 12.5 4.5 4.5L19 7.5" />),
};

// Plain CSS so the editor works with any styling setup. Prefixed to stay scoped.
const CSS = `
.pce-preview{position:absolute;top:16px;left:16px;z-index:2;width:clamp(200px,28vw,360px);height:clamp(130px,17.5vw,225px);min-width:160px;min-height:100px;resize:both;overflow:hidden;border-radius:12px;border:0.5px solid #d4d4d4;background:#fff}
.pce-bar{position:absolute;bottom:16px;left:50%;z-index:3;transform:translateX(-50%);display:flex;flex-direction:column;gap:4px;max-width:calc(100% - 24px);padding:4px;border-radius:14px;background:#0a0a0a;color:#f5f5f5;font:500 13px/1.2 ui-sans-serif,system-ui,sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.18)}
.pce-row{display:flex;align-items:center;gap:2px;overflow-x:auto}
.pce-button{display:grid;place-items:center;flex:none;width:36px;height:36px;border:0;border-radius:10px;background:transparent;color:rgba(255,255,255,.7);cursor:pointer;transition:background-color .15s,color .15s}
.pce-button:hover{background:rgba(255,255,255,.08);color:#fff}
.pce-button[aria-pressed=true]{background:rgba(255,255,255,.14);color:#fff}
.pce-button:focus-visible,.pce-done:focus-visible{outline:2px solid rgba(255,255,255,.6);outline-offset:-2px}
.pce-divider{flex:none;width:1px;height:20px;margin:0 4px;background:rgba(255,255,255,.12)}
.pce-done{flex:none;height:36px;margin-left:4px;padding:0 14px;border:0;border-radius:10px;background:#fff;color:#0a0a0a;font:inherit;cursor:pointer}
.pce-done:hover{background:#e5e5e5}
.pce-help{margin:0;padding:6px 8px;max-height:min(360px,50vh);overflow:auto}
.pce-help div{display:flex;justify-content:space-between;gap:24px;padding:7px 0;border-bottom:1px solid rgba(255,255,255,.06)}
.pce-help div:last-child{border-bottom:0}
.pce-help dt{color:rgba(255,255,255,.7)}
.pce-help dd{margin:0;color:#f5f5f5;white-space:nowrap}
@media (prefers-reduced-motion: reduce){.pce-button{transition:none}}
`;
