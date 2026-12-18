import { EDITOR_FILES, editorSource } from "@/lib/sources";

export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
	return EDITOR_FILES.map((file) => ({ file }));
}

export async function GET(
	_request: Request,
	{ params }: { params: Promise<{ file: string }> },
) {
	const { file } = await params;
	if (!(EDITOR_FILES as readonly string[]).includes(file))
		return new Response("Not found", { status: 404 });
	return new Response(editorSource(file as (typeof EDITOR_FILES)[number]), {
		headers: { "Content-Type": "text/plain; charset=utf-8" },
	});
}
