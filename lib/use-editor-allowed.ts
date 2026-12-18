"use client";

import { useEffect, useState } from "react";

/**
 * Phones get the carousel only. A phone is a narrow screen, or a touch-only
 * screen below tablet-landscape width. The CSS twin, for hiding the Edit
 * button before hydration, is `NO_EDITOR_HIDDEN`.
 */
export const NO_EDITOR_QUERY =
	"(max-width: 639px), (hover: none) and (pointer: coarse) and (max-width: 1023px)";
export const NO_EDITOR_HIDDEN =
	"[@media(max-width:639px),(hover:none)_and_(pointer:coarse)_and_(max-width:1023px)]:hidden";

export function useEditorAllowed() {
	const [allowed, setAllowed] = useState(true);
	useEffect(() => {
		const query = window.matchMedia(NO_EDITOR_QUERY);
		const update = () => setAllowed(!query.matches);
		update();
		query.addEventListener("change", update);
		return () => query.removeEventListener("change", update);
	}, []);
	return allowed;
}
