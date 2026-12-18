import { readFileSync } from "node:fs";
import path from "node:path";
import { GITHUB_URL, SITE_URL } from "@/lib/site";

// Literal paths keep Next's file tracing scoped to the files served here.

/** The single file people copy. The site renders it from disk so they never drift. */
export const carouselSource = () =>
	readFileSync(
		path.join(process.cwd(), "path-carousel", "path-carousel.tsx"),
		"utf8",
	);

/**
 * The path editor, served file by file for agents to download next to the
 * component. They live in `path-carousel-editor/`, a sibling of the component.
 */
export const EDITOR_FILES = [
	"path-editor.tsx",
	"editor.tsx",
	"pen-tool.tsx",
	"box-selection.tsx",
	"axis-lines.tsx",
	"world-transform-controls.tsx",
	"world-gizmo.ts",
	"camera.tsx",
	"camera-marker.tsx",
	"path.ts",
	"default-project.ts",
] as const;

export const editorSource = (file: (typeof EDITOR_FILES)[number]) =>
	readFileSync(path.join(process.cwd(), "editor", file), "utf8").replaceAll(
		'"@/path-carousel/path-carousel"',
		'"../path-carousel"',
	);

/** Instructions for setting the carousel up with an agent, with the site's own links. */
export const promptSource = () =>
	readFileSync(path.join(process.cwd(), "content", "prompt.md"), "utf8")
		.replaceAll("{{SITE_URL}}", SITE_URL)
		.replaceAll("{{GITHUB_URL}}", GITHUB_URL);
