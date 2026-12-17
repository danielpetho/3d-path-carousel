"use client";

import { useEffect, useMemo, useState } from "react";
import { useArenaChannel } from "./use-arena-channel";

/** Are.na channel the demo covers come from; loaded at runtime, not shipped in the repo. */
const CHANNEL = "album-covers-1506009603";
const CACHE_KEY = "3d-path-carousel-demo-images";

/** Demo image URLs, served from cache on repeat visits while the channel refreshes. */
export function useDemoImages() {
	const { images } = useArenaChannel(CHANNEL, { per: 100 });
	const [cached, setCached] = useState<string[]>([]);
	useEffect(() => {
		try {
			const saved: unknown = JSON.parse(localStorage.getItem(CACHE_KEY) ?? "[]");
			if (Array.isArray(saved))
				setCached(
					saved.filter(
						(url): url is string =>
							typeof url === "string" && url.startsWith("https://"),
					),
				);
		} catch {
			/* Storage is optional. */
		}
	}, []);
	useEffect(() => {
		if (!images.length) return;
		try {
			localStorage.setItem(
				CACHE_KEY,
				JSON.stringify(images.map((image) => image.url)),
			);
		} catch {
			/* Storage is optional. */
		}
	}, [images]);
	return useMemo(
		() => (images.length ? images.map((image) => image.url) : cached),
		[images, cached],
	);
}
