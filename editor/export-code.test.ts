import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { DEFAULT_PROJECT } from "./default-project";
import { exportCode, exportPrompt } from "./export-code";
import { decodeProject } from "./persistence";

const project = decodeProject(JSON.stringify(DEFAULT_PROJECT));
const source = readFileSync(join(__dirname, "../path-carousel/path-carousel.tsx"), "utf8");

describe("exportCode", () => {
	it("is one self-contained file with the path baked in", () => {
		const code = exportCode(project.points, project.settings, source);
		expect(code.startsWith(source.trimEnd())).toBe(true);
		expect(code).not.toContain('from "./path-carousel"');
		expect(code).toContain("const path: PathPoint[] = [");
		expect(code.match(/\{ anchor: \[/g)).toHaveLength(project.points.length);
		expect(code).toContain(`count={${DEFAULT_PROJECT.settings.count}}`);
	});
});

describe("exportPrompt", () => {
	it("appends the path and settings as JSON", () => {
		const text = exportPrompt("Build it.", project.points, project.settings);
		const json = text.slice(text.indexOf("```json") + 7, text.lastIndexOf("```"));
		const parsed = JSON.parse(json);
		expect(text.startsWith("Build it.")).toBe(true);
		expect(parsed.path).toHaveLength(project.points.length);
		expect(parsed.options.cardSize).toBe(DEFAULT_PROJECT.settings.size);
		expect(parsed.loop).toBe(false);
	});
});
