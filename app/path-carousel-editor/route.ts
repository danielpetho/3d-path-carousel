import { EDITOR_FILES } from "@/lib/sources";
import { SITE_URL } from "@/lib/site";

export const dynamic = "force-static";

/** A plain list of the editor's files, one URL per line, for agents and curl. */
export function GET() {
	return new Response(
		`${EDITOR_FILES.map((file) => `${SITE_URL}/path-carousel-editor/${file}`).join("\n")}\n`,
		{ headers: { "Content-Type": "text/plain; charset=utf-8" } },
	);
}
