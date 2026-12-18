import { useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import type { BezierPoint, Selection } from "./path";

type Props = {
	points: BezierPoint[];
	selections: Selection[];
	onSelectionsChange: (selections: Selection[]) => void;
};

const THRESHOLD = 4; // px a press moves before it becomes a box

/**
 * Figma-style marquee for the Move tool: drag on empty space to select the
 * points inside the box, live. Shift adds to the current selection. A press
 * that a point or the gizmo grabs (they turn orbit navigation off) is left alone.
 */
export function BoxSelection(props: Props) {
	const { gl, camera, controls } = useThree();
	const latest = useRef(props);
	latest.current = props;
	useEffect(() => {
		const canvas = gl.domElement;
		const orbit = controls as unknown as { enabled: boolean } | null;
		const overlay = document.createElement("div");
		overlay.className =
			"pointer-events-none absolute z-[5] border border-[#0d99ff] bg-[#0d99ff18]";
		overlay.hidden = true;
		canvas.parentElement?.appendChild(overlay);
		let press: {
			x: number;
			y: number;
			pointer: number;
			additive: boolean;
			base: Selection[];
			boxing: boolean;
		} | null = null;
		let suppressClick = false;

		const inside = (x0: number, y0: number, x1: number, y1: number) => {
			const rect = canvas.getBoundingClientRect();
			const [left, right] = [Math.min(x0, x1), Math.max(x0, x1)];
			const [top, bottom] = [Math.min(y0, y1), Math.max(y0, y1)];
			const hits: Selection[] = [];
			latest.current.points.forEach((p, index) => {
				const screen = p.anchor.clone().project(camera);
				const x = rect.left + ((screen.x + 1) * rect.width) / 2;
				const y = rect.top + ((1 - screen.y) * rect.height) / 2;
				if (
					screen.z >= -1 &&
					screen.z <= 1 &&
					x >= left &&
					x <= right &&
					y >= top &&
					y <= bottom
				)
					hits.push({ index, part: "anchor" });
			});
			return hits;
		};

		const down = (event: PointerEvent) => {
			if (event.button !== 0 || event.pointerType === "touch") return;
			press = {
				x: event.clientX,
				y: event.clientY,
				pointer: event.pointerId,
				additive: event.shiftKey,
				base: latest.current.selections,
				boxing: false,
			};
		};
		const move = (event: PointerEvent) => {
			if (!press || event.pointerId !== press.pointer) return;
			if (!press.boxing) {
				if (
					Math.hypot(event.clientX - press.x, event.clientY - press.y) <
					THRESHOLD
				)
					return;
				// A point or the gizmo took this press.
				if (orbit && !orbit.enabled) {
					press = null;
					return;
				}
				press.boxing = true;
				suppressClick = true;
				canvas.setPointerCapture(press.pointer);
			}
			event.preventDefault();
			event.stopImmediatePropagation();
			const rect = canvas.getBoundingClientRect();
			overlay.hidden = false;
			Object.assign(overlay.style, {
				left: `${Math.min(press.x, event.clientX) - rect.left}px`,
				top: `${Math.min(press.y, event.clientY) - rect.top}px`,
				width: `${Math.abs(event.clientX - press.x)}px`,
				height: `${Math.abs(event.clientY - press.y)}px`,
			});
			const hits = inside(press.x, press.y, event.clientX, event.clientY);
			const base = press.additive ? press.base : [];
			latest.current.onSelectionsChange([
				...base,
				...hits.filter(
					(hit) =>
						!base.some((s) => s.index === hit.index && s.part === hit.part),
				),
			]);
		};
		const finish = (event: PointerEvent) => {
			if (!press || event.pointerId !== press.pointer) return;
			if (press.boxing) {
				event.stopImmediatePropagation();
				if (canvas.hasPointerCapture(press.pointer))
					canvas.releasePointerCapture(press.pointer);
				if (event.type === "pointercancel")
					latest.current.onSelectionsChange(press.base);
			}
			press = null;
			overlay.hidden = true;
		};
		// The click that ends a box must not reach R3F as a "missed" click that clears it.
		const click = (event: MouseEvent) => {
			if (!suppressClick) return;
			suppressClick = false;
			event.stopImmediatePropagation();
		};

		canvas.addEventListener("pointerdown", down, true);
		canvas.addEventListener("click", click, true);
		window.addEventListener("pointermove", move, true);
		window.addEventListener("pointerup", finish, true);
		window.addEventListener("pointercancel", finish, true);
		return () => {
			overlay.remove();
			canvas.removeEventListener("pointerdown", down, true);
			canvas.removeEventListener("click", click, true);
			window.removeEventListener("pointermove", move, true);
			window.removeEventListener("pointerup", finish, true);
			window.removeEventListener("pointercancel", finish, true);
		};
	}, [gl, camera, controls]);
	return null;
}
