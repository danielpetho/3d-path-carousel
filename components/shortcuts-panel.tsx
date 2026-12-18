"use client";

import { useEffect, useState } from "react";
import { Kbd, KbdGroup } from "@/components/ui/kbd";

type Row = { keys: string[][]; label: string };
type Group = { title: string; rows: Row[] };

// Each entry in `keys` is one alternative; each alternative is a key combo.
const groups = (mod: string): Group[] => [
	{
		title: "Tools",
		rows: [
			{ keys: [["V"]], label: "Move: select and drag points, drag to box select" },
			{ keys: [["P"]], label: "Pen: draw the path" },
		],
	},
	{
		title: "Pen",
		rows: [
			{ keys: [["Click"]], label: "Add a point at the end" },
			{ keys: [["Drag"]], label: "Add a point and pull its handles" },
			{ keys: [["Click path"]], label: "Insert a point on the path" },
			{ keys: [["Click first point"]], label: "Close the path" },
			{ keys: [["Esc"], ["Enter"]], label: "Finish drawing" },
		],
	},
	{
		title: "Navigate",
		rows: [
			{
				keys: [[mod === "Ctrl" ? "Hold Alt" : "Hold Option"], ["Right-drag"]],
				label: "Orbit",
			},
			{ keys: [["Hold Space"], ["Middle-drag"], ["Two-finger swipe"]], label: "Pan" },
			{ keys: [["Pinch"], ["Scroll wheel"]], label: "Zoom" },
			{ keys: [["R"]], label: "Reset view" },
			{ keys: [["D"]], label: "Start or finish editing" },
		],
	},
	{
		title: "Edit",
		rows: [
			{ keys: [["Drag"]], label: "Box select" },
			{ keys: [["Shift", "Drag"]], label: "Add to the selection" },
			{ keys: [["Shift", "Click"]], label: "Toggle a point" },
			{ keys: [[mod, "A"]], label: "Select all" },
			{ keys: [["Delete"]], label: "Delete selected points" },
			{ keys: [[mod, "Z"]], label: "Undo" },
			{ keys: [["Esc"]], label: "Clear selection" },
		],
	},
];

/** Every editor shortcut, shown inside the toolbar when it grows open. */
export function ShortcutsPanel() {
	const [mod, setMod] = useState("Ctrl");
	useEffect(() => {
		if (/Mac|iPhone|iPad/.test(navigator.userAgent)) setMod("⌘");
	}, []);
	return (
		<div className="flex flex-col gap-4 font-[family-name:var(--font-funnel)] text-[#f4f4f4]">
			{groups(mod).map((group) => (
				<section key={group.title} className="flex flex-col gap-2">
					<h3 className="px-1 text-xs text-[#696969]">{group.title}</h3>
					<dl className="flex flex-col">
						{group.rows.map((row) => (
							<div
								key={row.label}
								className="flex min-h-9 items-center justify-between gap-4 border-b border-white/[0.06] py-1.5 pr-1 pl-1 text-[13px] font-medium last:border-b-0"
							>
								<dt className="text-[#888]">{row.label}</dt>
								<dd className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
									{row.keys.map((combo, index) => (
										<span key={combo.join("+")} className="flex items-center gap-1.5">
											{index > 0 && (
												<span className="text-xs text-[#696969]">or</span>
											)}
											<KbdGroup>
												{combo.map((key) => (
													<Kbd
														key={key}
														className="h-6 min-w-6 rounded-md bg-[#2c2b2b] px-1.5 font-[system-ui] text-xs text-[#d9d9d9]"
													>
														{key}
													</Kbd>
												))}
											</KbdGroup>
										</span>
									))}
								</dd>
							</div>
						))}
					</dl>
				</section>
			))}
		</div>
	);
}
