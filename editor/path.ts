import { DEFAULT_PROJECT } from "./default-project";
import { CatmullRomCurve3, CubicBezierCurve3, CurvePath, Vector3 } from "three";

export type BezierPoint = {
	anchor: Vector3;
	incoming: Vector3;
	outgoing: Vector3;
};
/** "hand" and "orbit" have no buttons: they are borrowed while Space or Option is held. */
export type Tool = "move" | "pen" | "hand" | "orbit";

export type Selection = { index: number; part: keyof BezierPoint };
export const clonePoints = (points: BezierPoint[]) =>
	points.map((p) => ({
		anchor: p.anchor.clone(),
		incoming: p.incoming.clone(),
		outgoing: p.outgoing.clone(),
	}));

export function initialPoints(seed = 0): BezierPoint[] {
	if (seed === 0)
		return DEFAULT_PROJECT.points.map((p) => ({
			anchor: new Vector3().fromArray(p.anchor),
			incoming: new Vector3().fromArray(p.incoming),
			outgoing: new Vector3().fromArray(p.outgoing),
		}));
	const source = new CatmullRomCurve3(
		Array.from({ length: 8 }, (_, i) => {
			const angle = (i / 8) * Math.PI * 2;
			const radius = 5.2 + Math.sin(i * 2.3 + seed * 1.7) * 1.2;
			return new Vector3(
				Math.cos(angle) * radius,
				Math.sin(angle * 2 + seed * 0.8) * 1.8,
				Math.sin(angle) * radius * 0.66,
			);
		}),
		true,
		"centripetal",
	);
	return Array.from({ length: 8 }, (_, i) => {
		const anchor = source.getPoint(i / 8);
		const tangent = source
			.getTangent(i / 8)
			.multiplyScalar(source.getLength() / 24);
		return {
			anchor,
			incoming: anchor.clone().sub(tangent),
			outgoing: anchor.clone().add(tangent),
		};
	});
}

export function buildPath(points: BezierPoint[], loop = false) {
	const path = new CurvePath<Vector3>();
	points.forEach((p, i) => {
		if (!loop && i === points.length - 1) return;
		const next = points[(i + 1) % points.length];
		const segment = new CubicBezierCurve3(
			p.anchor,
			p.outgoing,
			next.incoming,
			next.anchor,
		);
		segment.arcLengthDivisions = 1000;
		path.add(segment);
	});
	return path;
}

export function movePoint(
	points: BezierPoint[],
	selection: Selection,
	position: Vector3,
	linked: boolean,
) {
	const result = clonePoints(points);
	const p = result[selection.index];
	if (selection.part === "anchor") {
		const delta = position.clone().sub(p.anchor);
		p.incoming.add(delta);
		p.outgoing.add(delta);
		p.anchor.copy(position);
	} else {
		p[selection.part].copy(position);
		if (linked) {
			const other = selection.part === "incoming" ? "outgoing" : "incoming";
			p[other].copy(p.anchor).multiplyScalar(2).sub(position);
		}
	}
	return result;
}

// De Casteljau subdivision preserves the exact shape of the selected segment.
export function splitSegment(points: BezierPoint[], index: number, t = 0.5) {
	const result = clonePoints(points);
	const p = result[index],
		next = result[(index + 1) % result.length];
	const a = p.anchor.clone().lerp(p.outgoing, t);
	const b = p.outgoing.clone().lerp(next.incoming, t);
	const c = next.incoming.clone().lerp(next.anchor, t);
	const d = a.clone().lerp(b, t),
		e = b.clone().lerp(c, t);
	const anchor = d.clone().lerp(e, t);
	p.outgoing.copy(a);
	next.incoming.copy(c);
	result.splice(index + 1, 0, { anchor, incoming: d, outgoing: e });
	return result;
}

// One shared phase and a fixed distance offset keep spacing stable at every count.
export function carouselProgress(index: number, count: number, phase: number) {
	return (((phase + index / count) % 1) + 1) % 1;
}

export function translateSelection(
	points: BezierPoint[],
	selections: Selection[],
	delta: Vector3,
	linked: boolean,
) {
	const result = clonePoints(points);
	const keys = new Set(selections.map((s) => `${s.index}:${s.part}`));
	for (const { index, part } of selections) {
		const p = result[index];
		if (!p) continue;
		if (part === "anchor") {
			p.anchor.add(delta);
			p.incoming.add(delta);
			p.outgoing.add(delta);
		} else if (!keys.has(`${index}:anchor`)) {
			p[part].add(delta);
			const other = part === "incoming" ? "outgoing" : "incoming";
			if (linked && !keys.has(`${index}:${other}`))
				p[other].copy(p.anchor).multiplyScalar(2).sub(p[part]);
		}
	}
	return result;
}

/**
 * Whether a point's handle is drawn and can be grabbed. The open ends' outer
 * handles are hidden, except the one the pen extends from while it shapes the
 * next segment, as in Figma.
 */
export function isPartShown(
	points: BezierPoint[],
	loop: boolean,
	index: number,
	part: "anchor" | "incoming" | "outgoing",
	penEnd: "start" | "end" | null = null,
) {
	if (loop || part === "anchor") return true;
	if (part === "incoming" && index === 0)
		return penEnd === "start" && !points[0].incoming.equals(points[0].anchor);
	const last = points.length - 1;
	if (part === "outgoing" && index === last)
		return (
			penEnd === "end" && !points[last].outgoing.equals(points[last].anchor)
		);
	return true;
}
