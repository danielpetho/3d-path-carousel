import { carouselSource } from "@/lib/sources";

export const dynamic = "force-static";

export function GET() {
	return new Response(carouselSource(), {
		headers: { "Content-Type": "text/plain; charset=utf-8" },
	});
}
