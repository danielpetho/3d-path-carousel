import { promptSource } from "@/lib/sources";
import { GITHUB_URL, SITE_URL } from "@/lib/site";

export const dynamic = "force-static";

export function GET() {
	const body = `# 3D Path Carousel

> Image cards that travel along a 3D bezier path, with frosted glass edges, fog, drag along the path, scroll speed and a staggered intro. React Three Fiber.

- Source (one file): ${SITE_URL}/path-carousel.tsx
- Path editor (dev only, one URL per line): ${SITE_URL}/path-carousel-editor
- Path editor: ${SITE_URL} (press D)
- Repository: ${GITHUB_URL}

## Prompt

${promptSource()}`;
	return new Response(body, {
		headers: { "Content-Type": "text/plain; charset=utf-8" },
	});
}
