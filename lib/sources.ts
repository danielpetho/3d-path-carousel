import { readFileSync } from "node:fs";
import path from "node:path";

// Literal paths keep Next's file tracing scoped to these two files.

/** The single file people copy. The site renders it from disk so they never drift. */
export const carouselSource = () =>
	readFileSync(
		path.join(process.cwd(), "path-carousel", "path-carousel.tsx"),
		"utf8",
	);

/** Spec for recreating the carousel with an agent. */
export const promptSource = () =>
	readFileSync(path.join(process.cwd(), "content", "prompt.md"), "utf8");
