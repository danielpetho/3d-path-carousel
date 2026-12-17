import type {
	PathCarouselOptions,
	PathPoint,
	Vec3,
} from "@/path-carousel/path-carousel";
import type { BezierPoint } from "./path";
import type { Settings } from "./persistence";

/** Editor settings (flat, as saved in projects) → carousel options. */
export function settingsToOptions(settings: Settings): PathCarouselOptions {
	return {
		count: Math.round(settings.count),
		speed: settings.speed,
		autoplay: settings.playing,
		cardSize: settings.size,
		rotation: settings.rotation,
		depth: settings.imageDepth,
		roundness: settings.roundness,
		alignToPath: settings.followCurve,
		drag: settings.carouselDrag,
		wheel: true,
		intro: true,
		hover: settings.hoverEnabled
			? {
					lift: settings.hoverLift,
					duration: settings.hoverDuration,
					speed: settings.hoverSpeed,
				}
			: false,
		glass: settings.glass
			? {
					blur: settings.glassBlur,
					edge: settings.glassEdge,
					fade: settings.glassFade,
					sheen: settings.glassSheen,
				}
			: false,
		fog: settings.fog
			? { color: settings.fogColor, near: settings.fogNear, far: settings.fogFar }
			: false,
	};
}

const round = (value: number) => Math.round(value * 1000) / 1000;
const vec = (v: { x: number; y: number; z: number }): Vec3 => [
	round(v.x),
	round(v.y),
	round(v.z),
];

export function toPathPoints(points: BezierPoint[]): PathPoint[] {
	return points.map((p) => ({
		anchor: vec(p.anchor),
		incoming: vec(p.incoming),
		outgoing: vec(p.outgoing),
	}));
}

const literal = (value: unknown): string =>
	JSON.stringify(value)
		.replace(/"(\w+)":/g, "$1: ")
		.replace(/,/g, ", ");

/**
 * A ready-to-paste component with the current path and settings baked in.
 * With `source`, the carousel itself is included too, so it is one self-contained file.
 */
export function exportCode(
	points: BezierPoint[],
	settings: Settings,
	source?: string,
) {
	const usage = exportUsage(points, settings);
	if (!source) return usage;
	return `${source.trimEnd()}

// ---------------------------------------------------------------------------
// Your path and settings, from the editor
// ---------------------------------------------------------------------------

${usage.replace(/^import .*\n\n/, "")}`;
}

/** The recreate prompt, with the current path and settings appended. */
export function exportPrompt(
	prompt: string,
	points: BezierPoint[],
	settings: Settings,
) {
	const project = {
		loop: settings.loop,
		options: settingsToOptions(settings),
		path: toPathPoints(points),
	};
	return `${prompt.trimEnd()}

Use this path and these settings. Each point is a cubic bezier anchor with its incoming and outgoing handles, in world units; consecutive points form one segment (anchor, outgoing, next incoming, next anchor).

\`\`\`json
${JSON.stringify(project, null, 2)}
\`\`\`
`;
}

function exportUsage(points: BezierPoint[], settings: Settings) {
	const options = settingsToOptions(settings);
	const path = toPathPoints(points)
		.map(
			(p) =>
				`\t{ anchor: ${literal(p.anchor)}, incoming: ${literal(p.incoming)}, outgoing: ${literal(p.outgoing)} },`,
		)
		.join("\n");
	const props = Object.entries(options)
		.map(([key, value]) => `\t\t\t${key}={${literal(value)}}`)
		.join("\n");
	return `import { PathCarousel, type PathPoint } from "./path-carousel";

const path: PathPoint[] = [
${path}
];

// Your image URLs; they repeat across the cards.
const images = ["/covers/1.jpg", "/covers/2.jpg", "/covers/3.jpg"];

export function Carousel() {
	// The carousel fills its parent, so give the parent a size.
	return (
		<div style={{ height: "100dvh" }}>
			<PathCarousel
				path={path}
				loop={${settings.loop}}
				images={images}
${props.replaceAll("\t\t\t", "\t\t\t\t")}
			/>
		</div>
	);
}
`;
}
