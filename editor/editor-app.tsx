"use client";

import { Line } from "@react-three/drei";
import { Canvas, useThree } from "@react-three/fiber";
import { DialRoot, useDialKitController } from "dialkit";
import {
	type ComponentProps,
	memo,
	type ReactNode,
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { CopyButton, icons } from "@/components/copy-button";
import { IntroPanel } from "@/components/intro-panel";
import {
	type CarouselSettings,
	type SettingChange,
	SettingsPanel,
} from "@/components/settings-panel";
import { ShortcutsPanel } from "@/components/shortcuts-panel";
import { Button } from "@/components/ui/button";
import {
	type Tool,
	Toolbar,
	ToolbarButton,
	ToolbarDivider,
} from "@/components/toolbar";
import { useDemoImages } from "@/lib/use-demo-images";
import { useEditorAllowed } from "@/lib/use-editor-allowed";
import {
	CarouselScene,
	FitCamera,
	type PathCarouselOptions,
	type PathSamples,
	samplePath,
} from "@/path-carousel/path-carousel";
import { flushSync } from "react-dom";
import type { Vector3 } from "three";
import { CarouselCamera, PRESENTATION_CAMERA } from "./camera";
import { PresentationCameraMarker } from "./camera-marker";
import { PathEditor } from "./editor";
import type { PenEnd } from "./pen-tool";
import { exportCode, exportPrompt, settingsToOptions } from "./export-code";
import {
	type BezierPoint,
	buildPath,
	clonePoints,
	initialPoints,
	type Selection,
	splitSegment,
} from "./path";
import {
	DEFAULT_SETTINGS,
	decodeProject,
	encodeProject,
	projectSettings,
	STORAGE_KEY,
	type Settings,
} from "./persistence";

// Moving a point re-renders the editor every frame, so the UI around the canvas
// is memoized and its callbacks keep the same identity between renders.
function useStableCallback<A extends unknown[], R>(fn: (...args: A) => R) {
	const ref = useRef(fn);
	ref.current = fn;
	return useCallback((...args: A) => ref.current(...args), []);
}
const MemoIntroPanel = memo(IntroPanel);
type ToolbarPanel = "settings" | "shortcuts" | null;

/** A toolbar icon that blurs and shrinks away as an X blurs and grows in. */
function MorphToClose({ open, icon }: { open: boolean; icon: ReactNode }) {
	return (
		<span
			data-open={open}
			className="group/icon grid size-4.5 *:col-start-1 *:row-start-1 *:transition-[opacity,scale,filter] *:duration-200 *:ease-out motion-reduce:*:transition-none"
		>
			<span className="blur-none group-data-[open=true]/icon:scale-50 group-data-[open=true]/icon:opacity-0 group-data-[open=true]/icon:blur-[3px]">
				{icon}
			</span>
			<span className="scale-50 opacity-0 blur-[3px] group-data-[open=true]/icon:scale-100 group-data-[open=true]/icon:opacity-100 group-data-[open=true]/icon:blur-none">
				{icons.close}
			</span>
		</span>
	);
}

const EditorToolbar = memo(function EditorToolbar({
	tool,
	onToolChange,
	active,
	onCopyCode,
	onCopyPrompt,
	settings,
	onSettingChange,
	onResetPath,
	panel,
	onPanelChange,
}: {
	tool: Tool;
	onToolChange: (tool: Tool) => void;
	active: boolean;
	onCopyCode: () => Promise<boolean>;
	onCopyPrompt: () => Promise<boolean>;
	settings: CarouselSettings;
	onSettingChange: SettingChange;
	onResetPath: () => void;
	panel: ToolbarPanel;
	onPanelChange: (panel: ToolbarPanel) => void;
}) {
	const close = useCallback(() => onPanelChange(null), [onPanelChange]);
	const toggle = (next: Exclude<ToolbarPanel, null>) =>
		onPanelChange(panel === next ? null : next);
	return (
		<Toolbar
			tool={tool}
			onChange={onToolChange}
			active={active}
			panels={[
				{
					id: "editor-settings",
					label: "Settings",
					content: (
						<SettingsPanel values={settings} onChange={onSettingChange} />
					),
				},
				{
					id: "editor-shortcuts",
					label: "Keyboard shortcuts",
					content: <ShortcutsPanel />,
				},
			]}
			openPanel={panel && `editor-${panel}`}
			onPanelClose={close}
		>
			<ToolbarDivider />
			<CopyButton
				toolbar
				label="Export"
				aria-label="Export code"
				icon={icons.export}
				onCopy={onCopyCode}
			/>
			<CopyButton
				toolbar
				label="Prompt"
				aria-label="Copy prompt"
				icon={icons.prompt}
				onCopy={onCopyPrompt}
			/>
			<ToolbarDivider />
			<ToolbarButton tooltip="Reset path" onClick={onResetPath}>
				{icons.reset}
			</ToolbarButton>
			<ToolbarButton
				tooltip={panel === "shortcuts" ? "Close shortcuts" : "Keyboard shortcuts"}
				shortcut="?"
				aria-expanded={panel === "shortcuts"}
				aria-controls="editor-shortcuts"
				onClick={() => toggle("shortcuts")}
			>
				<MorphToClose open={panel === "shortcuts"} icon={icons.shortcuts} />
			</ToolbarButton>
			<ToolbarButton
				tooltip={panel === "settings" ? "Close settings" : "Settings"}
				aria-expanded={panel === "settings"}
				aria-controls="editor-settings"
				onClick={() => toggle("settings")}
			>
				<MorphToClose open={panel === "settings"} icon={icons.settings} />
			</ToolbarButton>
		</Toolbar>
	);
});

/** Narrow screens pull the camera back so the path stays in view. */
function FitZoom() {
	const { camera, size } = useThree();
	useEffect(() => {
		camera.zoom = Math.min(1, size.width / size.height / 1.35);
		camera.updateProjectionMatrix();
	}, [camera, size.width, size.height]);
	return null;
}

type EditorSceneProps = {
	debug: boolean;
	samples: PathSamples;
	images: string[];
	options: PathCarouselOptions;
	showPath: boolean;
	showCards: boolean;
	introKey: number;
	resetKey: number;
	tool: Tool;
	onIntroStart: () => void;
	editor: ComponentProps<typeof PathEditor>;
};

function EditorScene(props: EditorSceneProps) {
	const cameraTransition = useRef(false);
	return (
		<>
			<FitZoom />
			<CarouselScene
				samples={props.samples}
				images={props.images}
				options={props.options}
				paused={props.debug}
				interactive={!props.debug}
				showCards={props.showCards}
				introKey={props.introKey}
				onIntroStart={props.onIntroStart}
			/>
			{(props.showPath || props.debug) && (
				<Line
					points={props.samples.points}
					color="#a3a3a3"
					fog
					lineWidth={1}
				/>
			)}
			{props.debug && <PathEditor {...props.editor} />}
			<PresentationCameraMarker
				enabled={props.debug}
				transitioning={cameraTransition}
			/>
			<CarouselCamera
				debug={props.debug}
				transitioning={cameraTransition}
				tool={props.tool}
				resetKey={props.resetKey}
			/>
		</>
	);
}

// Fog and glass live in DialKit folders; projects store them as flat settings.
const NESTED_SETTINGS: Partial<Record<keyof Settings, string>> = {
	fog: "fog.enabled",
	fogColor: "fog.color",
	fogNear: "fog.near",
	fogFar: "fog.far",
	glass: "glass.enabled",
	glassBlur: "glass.frost",
	glassEdge: "glass.edge",
	glassFade: "glass.fade",
	glassSheen: "glass.sheen",
	hoverEnabled: "hover.enabled",
	hoverLift: "hover.lift",
	hoverDuration: "hover.duration",
	hoverSpeed: "hover.speed",
};
function dialSettings(values: Record<string, unknown>) {
	const flat = { ...values };
	for (const [key, path] of Object.entries(NESTED_SETTINGS)) {
		const [group, field] = path.split(".");
		const folder = values[group];
		flat[key] =
			folder && typeof folder === "object"
				? (folder as Record<string, unknown>)[field]
				: undefined;
	}
	return projectSettings(flat);
}

export function EditorApp({
	prompt,
	source,
}: {
	/** The recreate prompt; the current path is appended when copied. */
	prompt: string;
	/** path-carousel.tsx; copied code is this plus the current path. */
	source: string;
}) {
	const [points, setPoints] = useState<BezierPoint[]>(() => initialPoints());
	// Point drags render right away, in the same frame as the pointer move, so
	// the curve and handles stay under the cursor instead of trailing a frame.
	const updatePoints = useCallback(
		(next: BezierPoint[]) => flushSync(() => setPoints(next)),
		[],
	);
	const flushPoints = useCallback(() => {}, []);

	const [selections, setSelections] = useState<Selection[]>([]);
	const selection = selections.at(-1) ?? null;
	const setSelection = (next: Selection | null) =>
		setSelections(next ? [next] : []);
	// Undo restores the points and whether the path was closed.
	const history = useRef<{ points: BezierPoint[]; loop: boolean }[]>([]);
	const seed = useRef(0);
	const importInput = useRef<HTMLInputElement>(null);
	const [restored, setRestored] = useState(false);
	const [message, setMessage] = useState("");
	const [introKey, setIntroKey] = useState(0);
	const [resetKey, setResetKey] = useState(0);
	const resetView = () => setResetKey((key) => key + 1);
	const [introStarted, setIntroStarted] = useState(false);
	const images = useDemoImages();

	const remember = () => {
		history.current.push({ points: clonePoints(points), loop: dial.values.loop });
		if (history.current.length > 80) history.current.shift();
	};
	const undo = () => {
		const previous = history.current.pop();
		if (previous) {
			setPoints(previous.points);
			if (previous.loop !== dial.values.loop) dial.setValue("loop", previous.loop);
			setSelection(null);
		}
	};
	// Starts the path over from the default one. Undo brings your edits back.
	const resetPath = () => {
		remember();
		setPoints(initialPoints());
		if (dial.values.loop !== DEFAULT_SETTINGS.loop)
			dial.setValue("loop", DEFAULT_SETTINGS.loop);
		setSelection(null);
		setTool("move");
		resetView();
	};
	const insert = (index: number, t: number) => {
		remember();
		setPoints(splitSegment(points, index, t));
		setSelection({ index: index + 1, part: "anchor" });
	};
	const [tool, setTool] = useState<Tool>("move");
	// Tracked by hand: CSS :active can stay stuck after OrbitControls captures the pointer.
	const [grabbing, setGrabbing] = useState(false);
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
	// Holding Space borrows the hand tool, like Figma, and holding Option borrows
	// orbit, from any tool. Releasing the key returns to the tool you were using.
	const held = useRef<{ key: "Space" | "Alt"; from: Tool } | null>(null);
	const penAdd = (end: PenEnd, anchor: Vector3) => {
		remember();
		const point = {
			anchor: anchor.clone(),
			incoming: anchor.clone(),
			outgoing: anchor.clone(),
		};
		// The open end's outer handle shapes the new segment, as in Figma: a dragged
		// point bends it, a clicked corner keeps it straight.
		const current = clonePoints(points);
		const next = end === "end" ? [...current, point] : [point, ...current];
		setPoints(next);
		setSelection({ index: end === "end" ? next.length - 1 : 0, part: "anchor" });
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
		dial.setValue("loop", true);
		setTool("move");
	};
	// Settings or shortcuts, shown by growing the toolbar.
	const [panel, setPanel] = useState<ToolbarPanel>(null);
	const [devPanel, setDevPanel] = useState(false);
	const remove = () => {
		if (!selection) return;
		const indices = new Set(selections.map((s) => s.index));
		if (points.length - indices.size < (dial.values.loop ? 3 : 2)) return;
		remember();
		setPoints(points.filter((_, index) => !indices.has(index)));
		setSelection(null);
	};
	const applySettings = (settings: Settings) => {
		for (const key of Object.keys(settings) as (keyof Settings)[])
			dial.setValue(NESTED_SETTINGS[key] ?? key, settings[key]);
	};
	const exportProject = () => {
		const url = URL.createObjectURL(
			new Blob([encodeProject(points, dialSettings(dial.values))], {
				type: "application/json",
			}),
		);
		const link = document.createElement("a");
		link.href = url;
		link.download = "3d-path-carousel.json";
		link.click();
		setTimeout(() => URL.revokeObjectURL(url), 1000);
	};
	const copyText = async (text: string) => {
		try {
			await navigator.clipboard.writeText(text);
			setMessage("");
			return true;
		} catch {
			setMessage("Could not copy. Your browser blocked clipboard access.");
			return false;
		}
	};
	const copyCode = () =>
		copyText(exportCode(points, dialSettings(dial.values), source));
	const copyPrompt = () =>
		copyText(exportPrompt(prompt, points, dialSettings(dial.values)));

	const dial = useDialKitController(
		"3D Path Carousel",
		{
			debug: false,
			playing: DEFAULT_SETTINGS.playing,
			speed: [DEFAULT_SETTINGS.speed, -4, 4, 0.1],
			count: [DEFAULT_SETTINGS.count, 1, 300, 1],
			size: [DEFAULT_SETTINGS.size, 0.2, 2, 0.05],
			rotation: [DEFAULT_SETTINGS.rotation, -180, 180, 1],
			imageDepth: [DEFAULT_SETTINGS.imageDepth, 0, 0.3, 0.005],
			roundness: [DEFAULT_SETTINGS.roundness, 0, 0.45, 0.01],
			carouselDrag: DEFAULT_SETTINGS.carouselDrag,
			followCurve: DEFAULT_SETTINGS.followCurve,
			hover: {
				enabled: DEFAULT_SETTINGS.hoverEnabled,
				lift: [DEFAULT_SETTINGS.hoverLift, 0, 2, 0.05],
				duration: [DEFAULT_SETTINGS.hoverDuration, 0.05, 1.5, 0.05],
				speed: [DEFAULT_SETTINGS.hoverSpeed, 0, 1, 0.05],
			},
			glass: {
				enabled: DEFAULT_SETTINGS.glass,
				frost: [DEFAULT_SETTINGS.glassBlur, 0, 7, 0.1],
				edge: [DEFAULT_SETTINGS.glassEdge, 0, 0.5, 0.01],
				fade: [DEFAULT_SETTINGS.glassFade, 0, 1, 0.01],
				sheen: [DEFAULT_SETTINGS.glassSheen, 0, 1, 0.01],
			},
			fog: {
				enabled: DEFAULT_SETTINGS.fog,
				color: { type: "color", default: DEFAULT_SETTINGS.fogColor },
				near: [DEFAULT_SETTINGS.fogNear, 0, 300, 1],
				far: [DEFAULT_SETTINGS.fogFar, 1, 400, 1],
			},
			showPath: DEFAULT_SETTINGS.showPath,
			showImages: DEFAULT_SETTINGS.showImages,
			loop: DEFAULT_SETTINGS.loop,
			linkedHandles: DEFAULT_SETTINGS.linkedHandles,
			snap: DEFAULT_SETTINGS.snap,
			copyCode: { type: "action", label: "Copy code" },
			deletePoint: { type: "action", label: "Delete selected point" },
			undo: { type: "action", label: "Undo" },
			shuffle: { type: "action", label: "Shuffle path" },
			replayIntro: { type: "action", label: "Replay intro" },
			export: { type: "action", label: "Export JSON" },
			import: { type: "action", label: "Import JSON" },
		},
		{
			onAction: (action) => {
				if (action === "copyCode")
					void copyCode();
				if (action === "shuffle") {
					remember();
					setPoints(initialPoints(++seed.current));
					setSelection(null);
				}
				if (action === "deletePoint") remove();
				if (action === "undo") undo();
				if (action === "replayIntro") {
					setIntroStarted(false);
					setIntroKey((key) => key + 1);
				}
				if (action === "export") exportProject();
				if (action === "import") importInput.current?.click();
			},
		},
	);

	// Restore the last session's project; the page always opens in preview.
	// biome-ignore lint/correctness/useExhaustiveDependencies: runs once after mount.
	useEffect(() => {
		try {
			const saved = localStorage.getItem(STORAGE_KEY);
			if (saved) {
				const project = decodeProject(saved);
				setPoints(project.points);
				applySettings({ ...project.settings, debug: false });
			}
		} catch {
			setMessage(
				"Saved project could not be loaded. Import a JSON backup to recover it.",
			);
		}
		setRestored(true);
	}, []);
	const settings = dialSettings(dial.values);
	const serializedProject = encodeProject(points, settings);
	useEffect(() => {
		if (!restored) return;
		const save = () => {
			try {
				localStorage.setItem(STORAGE_KEY, serializedProject);
			} catch {
				setMessage(
					"Could not save in this browser. Export JSON to keep a backup.",
				);
			}
		};
		const timeout = window.setTimeout(save, 250);
		window.addEventListener("pagehide", save);
		return () => {
			window.clearTimeout(timeout);
			window.removeEventListener("pagehide", save);
		};
	}, [restored, serializedProject]);

	const samples = useMemo(
		() => samplePath(buildPath(points, dial.values.loop)),
		[points, dial.values.loop],
	);
	// Stable between renders unless a setting changes, so dragging a point doesn't
	// re-render every card.
	const optionsKey = JSON.stringify(settingsToOptions(settings));
	// biome-ignore lint/correctness/useExhaustiveDependencies: keyed by value.
	const options = useMemo(
		() => JSON.parse(optionsKey) as PathCarouselOptions,
		[optionsKey],
	);
	const debug = dial.values.debug;
	// Phones get the carousel only; shrinking to phone size leaves the editor.
	const editorAllowed = useEditorAllowed();
	useEffect(() => {
		if (!editorAllowed && dial.values.debug) dial.setValue("debug", false);
	}, [editorAllowed, dial]);
	// Leaving the editor closes the toolbar panel, so it opens collapsed next time.
	useEffect(() => {
		if (!debug) setPanel(null);
	}, [debug]);
	// The pen continues from the first point when it is selected, else from the last.
	const penEnd: PenEnd =
		!dial.values.loop && selection?.index === 0 && points.length > 1
			? "start"
			: "end";

	useEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			const target = event.target;
			if (
				target instanceof HTMLElement &&
				(target.matches("input, textarea, select") || target.isContentEditable)
			)
				return;
			const holdKey =
				event.code === "Space" ? "Space" : event.key === "Alt" ? "Alt" : null;
			if (debug && holdKey) {
				event.preventDefault();
				if (event.repeat || held.current?.key === holdKey) return;
				held.current = { key: holdKey, from: held.current?.from ?? tool };
				setTool(holdKey === "Space" ? "hand" : "orbit");
				return;
			}
			if (debug && event.key === "?") {
				event.preventDefault();
				setPanel((open) => (open === "shortcuts" ? null : "shortcuts"));
				return;
			}
			if (
				event.key.toLowerCase() === "d" &&
				!event.metaKey &&
				!event.ctrlKey &&
				!event.altKey
			) {
				event.preventDefault();
				if (event.shiftKey) {
					if (debug) setDevPanel((open) => !open);
					return;
				}
				event.stopPropagation();
				if (!editorAllowed && !debug) return;
				dial.setValue("debug", !debug);
				return;
			}
			if (!debug) return;
			if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "a") {
				event.preventDefault();
				setSelections(
					points.flatMap((_, index) =>
						(["anchor", "incoming", "outgoing"] as const)
							.filter(
								(part) =>
									dial.values.loop ||
									((part !== "incoming" || index > 0) &&
										(part !== "outgoing" || index < points.length - 1)),
							)
							.map((part) => ({ index, part })),
					),
				);
				return;
			}
			if (
				(event.metaKey || event.ctrlKey) &&
				event.key.toLowerCase() === "z" &&
				!event.shiftKey
			) {
				event.preventDefault();
				undo();
			} else if (event.key === "Delete" || event.key === "Backspace") {
				event.preventDefault();
				remove();
			} else if (
				!event.metaKey &&
				!event.ctrlKey &&
				!event.altKey &&
				["v", "p"].includes(event.key.toLowerCase())
			) {
				event.preventDefault();
				held.current = null;
				setTool(event.key.toLowerCase() === "p" ? "pen" : "move");
			} else if (
				event.key.toLowerCase() === "r" &&
				!event.metaKey &&
				!event.ctrlKey &&
				!event.altKey
			) {
				event.preventDefault();
				resetView();
			} else if (
				tool === "pen" &&
				(event.key === "Escape" || event.key === "Enter")
			) {
				// Finish the path, like Figma.
				setTool("move");
			} else if (event.key === "Escape") setSelection(null);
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
		onDragEnd: flushPoints,
		tool,
		pen: {
			end: penEnd,
			onInsert: insert,
			onAdd: penAdd,
			onPull: penPull,
			onPullEnd: flushPoints,
			onClose: closePath,
		},
		linked: dial.values.linkedHandles,
		snap: dial.values.snap,
		loop: dial.values.loop,
	};

	const stableCopyCode = useStableCallback(copyCode);
	const stableCopyPrompt = useStableCallback(copyPrompt);
	const stableResetPath = useStableCallback(resetPath);
	const openEditor = useStableCallback(() => {
		if (editorAllowed) dial.setValue("debug", true);
	});
	const changeSetting: SettingChange = useStableCallback<
		[keyof CarouselSettings, CarouselSettings[keyof CarouselSettings]],
		void
	>((key, value) => {
		// Closing or opening the path is undoable, like the pen's close.
		if (key === "loop") remember();
		dial.setValue(NESTED_SETTINGS[key] ?? key, value);
	});
	const panelSettingsKey = JSON.stringify({
		count: settings.count,
		size: settings.size,
		speed: settings.speed,
		loop: settings.loop,
		snap: settings.snap,
		rotation: settings.rotation,
		imageDepth: settings.imageDepth,
		roundness: settings.roundness,
		glass: settings.glass,
		glassBlur: settings.glassBlur,
		glassEdge: settings.glassEdge,
		glassFade: settings.glassFade,
		glassSheen: settings.glassSheen,
	} satisfies CarouselSettings);
	// biome-ignore lint/correctness/useExhaustiveDependencies: keyed by value.
	const panelSettings = useMemo(
		() => JSON.parse(panelSettingsKey) as CarouselSettings,
		[panelSettingsKey],
	);

	return (
		<main className="relative h-dvh overflow-hidden overscroll-none bg-white font-satoshi">
			<input
				ref={importInput}
				type="file"
				accept=".json,application/json"
				hidden
				onChange={async (event) => {
					const file = event.target.files?.[0];
					event.target.value = "";
					if (!file) return;
					try {
						const project = decodeProject(await file.text());
						remember();
						setPoints(project.points);
						applySettings({ ...project.settings, debug });
						setSelection(null);
						setMessage("");
					} catch (error) {
						setMessage(
							error instanceof Error
								? error.message
								: "Could not import this project.",
						);
					}
				}}
			/>
			{/* The full tuning panel, for the author only: Shift+D in the editor. */}
			{debug && devPanel && (
				<DialRoot position="bottom-right" defaultOpen productionEnabled />
			)}
			<div
				data-hand={
					debug && (tool === "hand" || tool === "orbit")
						? grabbing
							? "grabbing"
							: "grab"
						: undefined
				}
				onPointerDown={(event) => {
					if (event.button === 0) setGrabbing(true);
				}}
				className="h-dvh w-full touch-none data-[hand=grab]:cursor-grab data-[hand=grabbing]:cursor-grabbing"
				aria-label="3D path carousel. Press D to edit the path."
			>
				{restored && (
					<Canvas
						onPointerMissed={(event) => {
							if (!event.shiftKey) setSelection(null);
						}}
						// The page opens in preview; CarouselCamera flies to the editor view on D.
						camera={{ position: PRESENTATION_CAMERA, fov: 44 }}
						dpr={[1, 2]}
						gl={{ antialias: true }}
						fallback={<p className="p-8">This editor needs WebGL.</p>}
					>
						<EditorScene
							debug={debug}
							samples={samples}
							images={images}
							options={options}
							showPath={dial.values.showPath}
							showCards={!debug || dial.values.showImages}
							introKey={introKey}
							resetKey={resetKey}
							tool={tool}
							onIntroStart={() => setIntroStarted(true)}
							editor={editor}
						/>
					</Canvas>
				)}
			</div>
			{restored && (
				<aside
					className="absolute top-3 left-3 z-[2] h-28 w-45 min-w-45 resize overflow-hidden rounded-xl border-[0.5px] border-neutral-300 bg-white transition-[opacity,visibility] duration-200 data-[active=false]:pointer-events-none data-[active=false]:invisible data-[active=false]:opacity-0 motion-reduce:transition-none sm:top-5 sm:left-5 sm:h-[clamp(140px,17.5vw,225px)] sm:w-[clamp(220px,28vw,360px)]"
					data-active={debug}
					aria-hidden={!debug}
					inert={!debug}
					aria-label="Live preview from the presentation camera"
				>
					<Canvas
						frameloop={debug ? "always" : "demand"}
						camera={{ position: PRESENTATION_CAMERA, fov: 44 }}
						dpr={[1, 1.5]}
						gl={{ antialias: true }}
					>
						<FitCamera target={[0, 0, 0]} />
						<CarouselScene
							samples={samples}
							images={images}
							options={options}
							skipIntro
						/>
					</Canvas>
				</aside>
			)}
			<MemoIntroPanel
				key={introKey}
				started={introStarted}
				hidden={debug}
				onCopyCode={stableCopyCode}
				onCopyPrompt={stableCopyPrompt}
				onEdit={openEditor}
			/>
			<footer
				data-active={debug}
				inert={!debug}
				className="absolute bottom-3 left-1/2 z-[3] -translate-x-1/2 font-[family-name:var(--font-funnel)] transition-[opacity,visibility] duration-200 data-[active=false]:invisible data-[active=false]:opacity-0 motion-reduce:transition-none sm:bottom-5"
			>
				<EditorToolbar
					tool={held.current?.from ?? tool}
					onToolChange={setTool}
					active={debug}
					onCopyCode={stableCopyCode}
					onCopyPrompt={stableCopyPrompt}
					settings={panelSettings}
					onSettingChange={changeSetting}
					onResetPath={stableResetPath}
					panel={panel}
					onPanelChange={setPanel}
				/>
			</footer>
			{/* Leaves the editor; top-right, as the camera preview holds the top-left. */}
			<Button
				size="pill"
				data-active={debug}
				inert={!debug}
				aria-keyshortcuts="d"
				onClick={() => dial.setValue("debug", false)}
				className="absolute top-3 right-3 z-[3] border-black bg-black px-4 font-[family-name:var(--font-funnel)] text-white transition-[opacity,visibility,background-color] duration-200 hover:bg-neutral-800 data-[active=false]:invisible data-[active=false]:opacity-0 motion-reduce:transition-none sm:top-5 sm:right-5"
			>
				Done
			</Button>
			{message && (
				<p
					role="status"
					className="absolute top-3 left-1/2 z-[4] w-max max-w-[calc(100vw-24px)] -translate-x-1/2 rounded-lg border border-neutral-200 bg-white px-4 py-3 text-xs text-neutral-600"
				>
					{message}
				</p>
			)}
		</main>
	);
}
