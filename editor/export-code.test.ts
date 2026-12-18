import { describe, expect, it } from "vitest";
import { DEFAULT_PROJECT } from "./default-project";
import { exportPrompt } from "./export-code";
import { decodeProject } from "./persistence";

const project = decodeProject(JSON.stringify(DEFAULT_PROJECT));
const camera = { position: [0, 3, 16] as [number, number, number], target: [0, 0, 0] as [number, number, number], fov: 44 };

describe("exportPrompt", () => {
	it("appends the camera, path and settings as JSON", () => {
		const text = exportPrompt("Set it up.", project.points, project.settings, camera);
		const json = text.slice(text.indexOf("```json") + 7, text.lastIndexOf("```"));
		const parsed = JSON.parse(json);
		expect(text.startsWith("Set it up.")).toBe(true);
		expect(parsed.path).toHaveLength(project.points.length);
		expect(parsed.options.cardSize).toBe(DEFAULT_PROJECT.settings.size);
		expect(parsed.loop).toBe(false);
		expect(parsed.camera).toEqual(camera);
	});
});
