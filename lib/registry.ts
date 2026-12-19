import { carouselSource, EDITOR_FILES, editorSource } from "@/lib/sources";
import { AUTHOR_URL, SITE_URL } from "@/lib/site";

/**
 * A shadcn registry, built from the same files the site serves, so
 * `npx shadcn add <url>` always installs the deployed source.
 * https://ui.shadcn.com/docs/registry
 */

const SCHEMA = "https://ui.shadcn.com/schema/registry-item.json";
const AUTHOR = `Daniel Petho <${AUTHOR_URL}>`;

export const REGISTRY_ITEMS = ["path-marquee", "path-marquee-editor"] as const;
export type RegistryItemName = (typeof REGISTRY_ITEMS)[number];

export const registryUrl = (name: RegistryItemName) =>
	`${SITE_URL}/r/${name}.json`;

const file = (target: string, content: string) => ({
	path: target,
	type: "registry:component",
	target,
	content,
});

export function registryItem(name: RegistryItemName) {
	if (name === "path-marquee") {
		return {
			$schema: SCHEMA,
			name,
			type: "registry:block",
			author: AUTHOR,
			title: "Path Marquee",
			description: "Image cards that travel along a 3D bezier path.",
			dependencies: ["three", "@react-three/fiber", "@react-three/drei"],
			devDependencies: ["@types/three"],
			files: [file("components/path-carousel.tsx", carouselSource())],
		};
	}
	return {
		$schema: SCHEMA,
		name,
		type: "registry:block",
		author: AUTHOR,
		title: "Path Marquee editor",
		description:
			"A development-only 3D editor for the marquee's path. Installs the marquee too.",
		registryDependencies: [registryUrl("path-marquee")],
		files: EDITOR_FILES.map((f) =>
			file(`components/path-carousel-editor/${f}`, editorSource(f)),
		),
	};
}
