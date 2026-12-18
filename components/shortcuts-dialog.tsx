"use client";

import { useEffect, useState } from "react";
import {
	Dialog,
	DialogContent,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { Kbd, KbdGroup } from "@/components/ui/kbd";

type Row = { keys: string[][]; label: string };
type Group = { title: string; rows: Row[] };

// Each entry in `keys` is one alternative; each alternative is a key combo.
const groups = (mod: string): Group[] => [
	{
		title: "Tools",
		rows: [
			{ keys: [["V"]], label: "Move: select and drag points, drag to box select" },
			{ keys: [["H"], ["Hold Space"]], label: "Hand: drag to pan" },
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
			{ keys: [["Right-drag"], [mod === "Ctrl" ? "Hold Alt" : "Hold Option"]], label: "Orbit" },
			{ keys: [["Shift", "Right-drag"], ["Hold Space"]], label: "Pan" },
			{ keys: [["Scroll"]], label: "Zoom" },
			{ keys: [["R"]], label: "Reset view" },
			{ keys: [["D"]], label: "Toggle preview" },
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

export function ShortcutsDialog({
	open,
	onOpenChange,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
}) {
	const [mod, setMod] = useState("Ctrl");
	useEffect(() => {
		if (/Mac|iPhone|iPad/.test(navigator.userAgent)) setMod("⌘");
	}, []);
	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="max-h-[calc(100dvh-2rem)] grid-rows-[auto_minmax(0,1fr)] font-satoshi sm:max-w-md">
				<DialogHeader>
					<DialogTitle>Keyboard shortcuts</DialogTitle>
				</DialogHeader>
				<div className="-mx-4 flex flex-col gap-4 overflow-y-auto overscroll-contain px-4">
					{groups(mod).map((group) => (
						<section key={group.title}>
							<h3 className="mb-1 text-xs font-medium text-muted-foreground">
								{group.title}
							</h3>
							<dl>
								{group.rows.map((row) => (
									<div
										key={row.label}
										className="flex items-center justify-between gap-4 border-b-[0.5px] py-2 last:border-b-0"
									>
										<dt>{row.label}</dt>
										<dd className="flex shrink-0 items-center gap-1.5">
											{row.keys.map((combo, index) => (
												<span
													key={combo.join("+")}
													className="flex items-center gap-1.5"
												>
													{index > 0 && (
														<span className="text-xs text-muted-foreground">
															or
														</span>
													)}
													<KbdGroup>
														{combo.map((key) => (
															<Kbd key={key}>{key}</Kbd>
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
			</DialogContent>
		</Dialog>
	);
}
