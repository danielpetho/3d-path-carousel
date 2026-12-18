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

/** The setup prompt, with the current camera, path and settings appended. */
export function exportPrompt(
	prompt: string,
	points: BezierPoint[],
	settings: Settings,
	camera: { position: Vec3; target: Vec3; fov: number },
) {
	const carousel = {
		camera,
		loop: settings.loop,
		options: settingsToOptions(settings),
		path: toPathPoints(points),
	};
	return `${prompt.trimEnd()}

## Your carousel

The camera, path and settings from the editor. Each path point is a cubic bezier anchor with its incoming and outgoing handles, in world units; consecutive points form one segment (anchor, outgoing, next incoming, next anchor).

\`\`\`json
${JSON.stringify(carousel, null, 2)}
\`\`\`
`;
}
