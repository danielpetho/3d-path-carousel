import { promptSource } from "@/lib/sources";
import { AUTHOR_URL, GITHUB_URL, SITE_URL } from "@/lib/site";

export const dynamic = "force-static";

export function GET() {
	const body = `# Path Marquee

> Image cards that travel along a 3D bezier path, with frosted glass edges, fog, drag along the path, scroll speed and a staggered intro. React Three Fiber.

- Install with the shadcn CLI: \`npx shadcn@latest add ${SITE_URL}/r/path-marquee-editor.json\` (component and dev-only path editor), or \`${SITE_URL}/r/path-marquee.json\` for the component alone
- Source (one file): ${SITE_URL}/path-carousel.tsx
- Path editor: ${SITE_URL} (press D)
- Repository: ${GITHUB_URL}
- Built by Daniel Petho: ${AUTHOR_URL}

## Prompt

${promptSource()}`;
	return new Response(body, {
		headers: { "Content-Type": "text/markdown; charset=utf-8" },
	});
}
