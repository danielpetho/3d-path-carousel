import { useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import type { BezierPoint, Selection } from "./path";

type Props = {
	points: BezierPoint[];
	loop: boolean;
	onBoxSelect: (points: Selection[], toggle: boolean) => void;
};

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
		let gesture: {
			x: number;
			y: number;
			enabled: boolean;
			pointer: number;
		} | null = null;
		let suppressClick = false;
		let armed = false;
		const keydown = (event: KeyboardEvent) => {
			const target = event.target;
			if (
				target instanceof HTMLElement &&
				(target.matches("input,textarea,select") || target.isContentEditable)
			)
				return;
			if (
				event.key.toLowerCase() === "b" &&
				!event.metaKey &&
				!event.ctrlKey &&
				!event.altKey
			) {
				event.preventDefault();
				armed = true;
				canvas.style.cursor = "crosshair";
			}
			if (event.key === "Escape") {
				armed = false;
				canvas.style.cursor = "";
			}
		};
		const down = (event: PointerEvent) => {
			if ((!event.shiftKey && !armed) || event.button !== 0) return;
			event.preventDefault();
			event.stopImmediatePropagation();
			gesture = {
				x: event.clientX,
				y: event.clientY,
				enabled: orbit?.enabled ?? true,
				pointer: event.pointerId,
			};
			suppressClick = true;
			if (orbit) orbit.enabled = false;
			canvas.setPointerCapture(event.pointerId);
		};
		const move = (event: PointerEvent) => {
			if (!gesture) return;
			event.preventDefault();
			event.stopImmediatePropagation();
			const rect = canvas.getBoundingClientRect();
			overlay.hidden = false;
			Object.assign(overlay.style, {
				left: `${Math.min(gesture.x, event.clientX) - rect.left}px`,
				top: `${Math.min(gesture.y, event.clientY) - rect.top}px`,
				width: `${Math.abs(event.clientX - gesture.x)}px`,
				height: `${Math.abs(event.clientY - gesture.y)}px`,
			});
		};
		const finish = (event: PointerEvent) => {
			if (!gesture) return;
			event.preventDefault();
			event.stopImmediatePropagation();
			const rect = canvas.getBoundingClientRect();
			const click =
				Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) < 5;
			const padding = click ? 9 : 0;
			const left = Math.min(gesture.x, event.clientX) - padding,
				right = Math.max(gesture.x, event.clientX) + padding;
			const top = Math.min(gesture.y, event.clientY) - padding,
				bottom = Math.max(gesture.y, event.clientY) + padding;
			const hits: { selection: Selection; distance: number }[] = [];
			latest.current.points.forEach((p, index) => {
				for (const part of ["anchor", "incoming", "outgoing"] as const) {
					if (
						!latest.current.loop &&
						((index === 0 && part === "incoming") ||
							(index === latest.current.points.length - 1 &&
								part === "outgoing"))
					)
						continue;
					const screen = p[part].clone().project(camera);
					const x = rect.left + ((screen.x + 1) * rect.width) / 2,
						y = rect.top + ((1 - screen.y) * rect.height) / 2;
					if (
						screen.z >= -1 &&
						screen.z <= 1 &&
						x >= left &&
						x <= right &&
						y >= top &&
						y <= bottom
					)
						hits.push({
							selection: { index, part },
							distance: Math.hypot(x - event.clientX, y - event.clientY),
						});
				}
			});
			if (event.type !== "pointercancel")
				latest.current.onBoxSelect(
					click
						? hits
								.sort((a, b) => a.distance - b.distance)
								.slice(0, 1)
								.map((h) => h.selection)
						: hits.map((h) => h.selection),
					click,
				);
			if (orbit) orbit.enabled = gesture.enabled;
			if (canvas.hasPointerCapture(gesture.pointer))
				canvas.releasePointerCapture(gesture.pointer);
			gesture = null;
			armed = false;
			canvas.style.cursor = "";
			overlay.hidden = true;
		};
		const click = (event: MouseEvent) => {
			if (suppressClick) {
				event.stopImmediatePropagation();
				suppressClick = false;
			}
		};
		window.addEventListener("keydown", keydown);
		canvas.addEventListener("pointerdown", down, true);
		canvas.addEventListener("click", click, true);
		window.addEventListener("pointermove", move, true);
		window.addEventListener("pointerup", finish, true);
		window.addEventListener("pointercancel", finish, true);
		return () => {
			if (gesture && orbit) orbit.enabled = gesture.enabled;
			overlay.remove();
			canvas.style.cursor = "";
			window.removeEventListener("keydown", keydown);
			canvas.removeEventListener("pointerdown", down, true);
			canvas.removeEventListener("click", click, true);
			window.removeEventListener("pointermove", move, true);
			window.removeEventListener("pointerup", finish, true);
			window.removeEventListener("pointercancel", finish, true);
		};
	}, [gl, camera, controls]);
	return null;
}
