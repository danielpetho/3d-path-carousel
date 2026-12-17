import { describe, expect, it } from "vitest";
import { DEFAULT_PROJECT } from "./default-project";
import { initialPoints } from "./path";
import {
	DEFAULT_SETTINGS,
	encodeProject,
	decodeProject,
	projectSettings,
} from "./persistence";

describe("saved marquee projects", () => {
	it("adds new image controls when importing older projects", () => {
		const old = JSON.parse(encodeProject(initialPoints(), DEFAULT_SETTINGS));
		delete old.settings.roundness;
		delete old.settings.hoverEnabled;
		delete old.settings.hoverLift;
		delete old.settings.hoverDuration;
		delete old.settings.hoverSpeed;
		delete old.settings.carouselDrag;
		expect(decodeProject(JSON.stringify(old)).settings).toEqual(
			DEFAULT_SETTINGS,
		);
	});
	it("starts from the exact supplied seven-point project", () => {
		expect(
			JSON.parse(encodeProject(initialPoints(), DEFAULT_SETTINGS)),
		).toEqual(DEFAULT_PROJECT);
	});
	it("round-trips every anchor, handle, and setting", () => {
		const points = initialPoints();
		points[2].incoming.set(1.25, -4.5, 9);
		const settings = { ...DEFAULT_SETTINGS, count: 300, loop: true };
		const restored = decodeProject(encodeProject(points, settings));
		expect(restored.settings).toEqual(settings);
		expect(
			restored.points.map((p) => [
				p.anchor.toArray(),
				p.incoming.toArray(),
				p.outgoing.toArray(),
			]),
		).toEqual(
			points.map((p) => [
				p.anchor.toArray(),
				p.incoming.toArray(),
				p.outgoing.toArray(),
			]),
		);
	});
	it("validates and bounds imported settings", () => {
		expect(
			projectSettings({ count: 999, speed: -20, size: NaN, debug: "yes" }),
		).toEqual({ ...DEFAULT_SETTINGS, count: 300, speed: -4 });
	});
	it("rejects invalid coordinates and unsupported versions", () => {
		const value = JSON.parse(encodeProject(initialPoints(), DEFAULT_SETTINGS));
		value.points[0].anchor = [0, "bad", 1];
		expect(() => decodeProject(JSON.stringify(value))).toThrow(
			"Invalid path coordinates",
		);
		value.version = 99;
		expect(() => decodeProject(JSON.stringify(value))).toThrow();
	});
});
