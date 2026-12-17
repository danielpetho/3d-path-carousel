import { describe, expect, it } from "vitest";
import { Vector3 } from "three";
import {
	buildPath,
	initialPoints,
	movePoint,
	splitSegment,
	carouselProgress,
	translateSelection,
} from "./path";

describe("3D Bézier editing", () => {
	it("subdivides without changing the curve", () => {
		const points = initialPoints();
		const before = buildPath(points).curves[0];
		const split = buildPath(splitSegment(points, 0));
		for (let i = 0; i <= 20; i++) {
			const t = i / 20;
			const actual =
				t <= 0.5
					? split.curves[0].getPoint(t * 2)
					: split.curves[1].getPoint((t - 0.5) * 2);
			expect(actual.distanceTo(before.getPoint(t))).toBeLessThan(1e-10);
		}
	});
	it("splits at any parameter without changing the curve", () => {
		const points = initialPoints();
		const before = buildPath(points).curves[2];
		const split = buildPath(splitSegment(points, 2, 0.3));
		expect(split.curves[2].getPoint(1).distanceTo(before.getPoint(0.3))).toBeLessThan(1e-10);
		for (let i = 0; i <= 20; i++) {
			const t = i / 20;
			const actual =
				t <= 0.3
					? split.curves[2].getPoint(t / 0.3)
					: split.curves[3].getPoint((t - 0.3) / 0.7);
			expect(actual.distanceTo(before.getPoint(t))).toBeLessThan(1e-9);
		}
	});
	it("translates handles with their anchor without mutating history", () => {
		const points = initialPoints(),
			delta = new Vector3(1, 2, 3);
		const moved = movePoint(
			points,
			{ index: 0, part: "anchor" },
			points[0].anchor.clone().add(delta),
			true,
		);
		expect(
			moved[0].incoming.distanceTo(points[0].incoming.clone().add(delta)),
		).toBeLessThan(1e-10);
		expect(
			moved[0].outgoing.distanceTo(points[0].outgoing.clone().add(delta)),
		).toBeLessThan(1e-10);
	});
	it("mirrors linked handles and leaves free handles independent", () => {
		const points = initialPoints(),
			position = new Vector3(2, 3, 4);
		const linked = movePoint(
			points,
			{ index: 0, part: "incoming" },
			position,
			true,
		);
		expect(
			linked[0].outgoing
				.clone()
				.add(position)
				.distanceTo(points[0].anchor.clone().multiplyScalar(2)),
		).toBeLessThan(1e-10);
		const free = movePoint(
			points,
			{ index: 0, part: "incoming" },
			position,
			false,
		);
		expect(free[0].outgoing.equals(points[0].outgoing)).toBe(true);
	});
	it("leaves the curve open by default", () => {
		const points = initialPoints();
		const path = buildPath(points);
		expect(path.curves).toHaveLength(points.length - 1);
		expect(path.getPointAt(0).equals(points[0].anchor)).toBe(true);
		expect(path.getPointAt(1).distanceTo(points.at(-1)!.anchor)).toBeLessThan(
			1e-10,
		);
		expect(path.getPointAt(0).distanceTo(path.getPointAt(1))).toBeGreaterThan(
			1,
		);
	});
	it("closes the loop seamlessly", () => {
		const path = buildPath(initialPoints(), true);
		expect(path.getPointAt(0).distanceTo(path.getPointAt(1))).toBeLessThan(
			1e-10,
		);
	});
});

describe("carousel distance spacing", () => {
	it("spaces cards equally across segments of different lengths at any phase", () => {
		const at = (x: number) => ({
			anchor: new Vector3(x, 0, 0),
			incoming: new Vector3(x - 0.1, 0, 0),
			outgoing: new Vector3(x + 0.1, 0, 0),
		});
		const path = buildPath([at(0), at(1), at(10)]);
		for (const phase of [0, 0.17, -0.2, 12.95]) {
			const positions = Array.from(
				{ length: 10 },
				(_, i) => path.getPoint(carouselProgress(i, 10, phase)).x,
			).sort((a, b) => a - b);
			for (let i = 1; i < positions.length; i++)
				expect(positions[i] - positions[i - 1]).toBeCloseTo(1, 4);
		}
	});
});

describe("group selection", () => {
	it("moves selected anchors and their handles only once", () => {
		const points = initialPoints(),
			delta = new Vector3(2, -1, 3);
		const moved = translateSelection(
			points,
			[
				{ index: 0, part: "incoming" },
				{ index: 0, part: "anchor" },
				{ index: 0, part: "outgoing" },
				{ index: 1, part: "anchor" },
			],
			delta,
			true,
		);
		for (const index of [0, 1])
			for (const part of ["anchor", "incoming", "outgoing"] as const)
				expect(
					moved[index][part].distanceTo(points[index][part].clone().add(delta)),
				).toBeLessThan(1e-10);
		expect(moved[2].anchor.equals(points[2].anchor)).toBe(true);
	});
	it("translates two selected handles without remirroring them", () => {
		const points = initialPoints(),
			delta = new Vector3(1, 2, 3);
		const moved = translateSelection(
			points,
			[
				{ index: 1, part: "incoming" },
				{ index: 1, part: "outgoing" },
			],
			delta,
			true,
		);
		expect(
			moved[1].incoming.distanceTo(points[1].incoming.clone().add(delta)),
		).toBeLessThan(1e-10);
		expect(
			moved[1].outgoing.distanceTo(points[1].outgoing.clone().add(delta)),
		).toBeLessThan(1e-10);
	});
});
