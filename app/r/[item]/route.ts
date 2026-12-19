import { notFound } from "next/navigation";
import {
	REGISTRY_ITEMS,
	type RegistryItemName,
	registryItem,
} from "@/lib/registry";

export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
	return REGISTRY_ITEMS.map((name) => ({ item: `${name}.json` }));
}

/** shadcn registry items: `npx shadcn@latest add <site>/r/path-marquee.json`. */
export async function GET(
	_request: Request,
	{ params }: { params: Promise<{ item: string }> },
) {
	const { item } = await params;
	const name = item.replace(/\.json$/, "") as RegistryItemName;
	if (!REGISTRY_ITEMS.includes(name)) notFound();
	return Response.json(registryItem(name));
}
