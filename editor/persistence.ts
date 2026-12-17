import { Vector3 } from "three";
import { DEFAULT_PROJECT } from "./default-project";
import type { BezierPoint } from "./path";

export const STORAGE_KEY = "3d-path-carousel-project-v1";
export const DEFAULT_SETTINGS = { ...DEFAULT_PROJECT.settings };
export type Settings = typeof DEFAULT_SETTINGS;
const ranges: Partial<Record<keyof Settings, [number, number]>> = {
	speed: [-4, 4],
	count: [1, 300],
	size: [0.2, 2],
	rotation: [-180, 180],
	imageDepth: [0, 0.3],
	roundness: [0, 0.45],
	hoverLift: [0, 2],
	hoverDuration: [0.05, 1.5],
	hoverSpeed: [0, 1],
	fogNear: [0, 300],
	fogFar: [1, 400],
	glassBlur: [0, 7],
	glassEdge: [0, 0.5],
	glassFade: [0, 1],
	glassSheen: [0, 1],
};
export function projectSettings(values: Record<string, unknown>): Settings {
	const result = { ...DEFAULT_SETTINGS };
	for (const key of Object.keys(result) as (keyof Settings)[]) {
		const value = values[key];
		if (
			typeof DEFAULT_SETTINGS[key] === "boolean" &&
			typeof value === "boolean"
		)
			Object.assign(result, { [key]: value });
		if (
			typeof DEFAULT_SETTINGS[key] === "string" &&
			typeof value === "string" &&
			/^#[0-9a-f]{6}$/i.test(value)
		)
			Object.assign(result, { [key]: value });
		const range = ranges[key];
		if (range && typeof value === "number" && Number.isFinite(value)) {
			const clamped = Math.max(range[0], Math.min(range[1], value));
			Object.assign(result, {
				[key]: key === "count" ? Math.round(clamped) : clamped,
			});
		}
	}
	return result;
}
export function encodeProject(points: BezierPoint[], settings: Settings) {
	return JSON.stringify(
		{
			version: 1,
			settings,
			points: points.map((p) => ({
				anchor: p.anchor.toArray(),
				incoming: p.incoming.toArray(),
				outgoing: p.outgoing.toArray(),
			})),
		},
		null,
		2,
	);
}
export function decodeProject(json: string): {
	points: BezierPoint[];
	settings: Settings;
} {
	const value = JSON.parse(json);
	if (
		!value ||
		value.version !== 1 ||
		!Array.isArray(value.points) ||
		value.points.length < 2 ||
		value.points.length > 1000
	)
		throw new Error("This is not a valid 3D Path Carousel project.");
	const settings = projectSettings(value.settings ?? {});
	if (settings.loop && value.points.length < 3)
		throw new Error("A loop needs at least three anchors.");
	const vector = (value: unknown) => {
		if (
			!Array.isArray(value) ||
			value.length !== 3 ||
			!value.every(
				(n) => typeof n === "number" && Number.isFinite(n) && Math.abs(n) < 1e6,
			)
		)
			throw new Error("Invalid path coordinates.");
		return new Vector3(value[0], value[1], value[2]);
	};
	const points = value.points.map((p: Record<string, unknown>) => ({
		anchor: vector(p?.anchor),
		incoming: vector(p?.incoming),
		outgoing: vector(p?.outgoing),
	}));
	return { points, settings };
}
