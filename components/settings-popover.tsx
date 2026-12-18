"use client";

import { Popover } from "@base-ui/react/popover";
import { Slider } from "@base-ui/react/slider";
import { Switch } from "@base-ui/react/switch";
import { SlidersHorizontalIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { ToolbarButton } from "@/components/toolbar";
import {
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from "@/components/ui/tooltip";

export type CarouselSettings = {
	count: number;
	size: number;
	speed: number;
	loop: boolean;
	snap: boolean;
};

const SLIDERS: {
	key: "count" | "size" | "speed";
	label: string;
	min: number;
	max: number;
	step: number;
	digits: number;
}[] = [
	{ key: "count", label: "Cards", min: 1, max: 300, step: 1, digits: 0 },
	{ key: "size", label: "Size", min: 0.2, max: 2, step: 0.05, digits: 2 },
	{ key: "speed", label: "Speed", min: -4, max: 4, step: 0.1, digits: 1 },
];

const SWITCHES: { key: "loop" | "snap"; label: string }[] = [
	{ key: "loop", label: "Closed path" },
	{ key: "snap", label: "Snap to grid" },
];

/** The few carousel settings visitors need, in a popover styled like the toolbar. */
export function SettingsPopover({
	values,
	onChange,
}: {
	values: CarouselSettings;
	onChange: <K extends keyof CarouselSettings>(
		key: K,
		value: CarouselSettings[K],
	) => void;
}) {
	return (
		<Popover.Root>
			<Tooltip>
				<TooltipTrigger
					render={
						<Popover.Trigger
							render={<ToolbarButton aria-label="Settings" />}
						/>
					}
				>
					<HugeiconsIcon
						icon={SlidersHorizontalIcon}
						className="size-4.5"
						strokeWidth={1.8}
						aria-hidden="true"
					/>
				</TooltipTrigger>
				<TooltipContent
					sideOffset={10}
					className="font-[family-name:var(--font-funnel)]"
				>
					Settings
				</TooltipContent>
			</Tooltip>
			<Popover.Portal>
				<Popover.Positioner
					side="top"
					align="end"
					sideOffset={14}
					className="isolate z-50"
				>
					<Popover.Popup className="w-64 origin-(--transform-origin) rounded-xl bg-neutral-950 p-3 font-[family-name:var(--font-funnel)] text-sm text-white shadow-[0_8px_24px_-6px_rgb(0_0_0/0.35)] transition-[opacity,scale] duration-150 ease-out data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0 motion-reduce:transition-none">
						<div className="flex flex-col gap-3.5">
							{SLIDERS.map((item) => (
								<Slider.Root
									key={item.key}
									value={values[item.key]}
									min={item.min}
									max={item.max}
									step={item.step}
									onValueChange={(value) => onChange(item.key, value)}
									className="flex flex-col gap-2"
								>
									<div className="flex items-center justify-between">
										<Slider.Label className="text-neutral-400">
											{item.label}
										</Slider.Label>
										<span className="text-neutral-300 tabular-nums">
											{values[item.key].toFixed(item.digits)}
										</span>
									</div>
									<Slider.Control className="flex h-4 w-full touch-none items-center select-none">
										<Slider.Track className="h-1 w-full rounded-full bg-white/15">
											<Slider.Indicator className="rounded-full bg-white" />
											<Slider.Thumb className="size-3.5 rounded-full bg-white shadow-[0_0_0_3px_rgb(10_10_10)] outline-none focus-visible:ring-2 focus-visible:ring-white/50" />
										</Slider.Track>
									</Slider.Control>
								</Slider.Root>
							))}
							<div className="h-px bg-white/10" />
							{SWITCHES.map((item) => (
								// biome-ignore lint/a11y/noLabelWithoutControl: the switch inside is the control.
								<label
									key={item.key}
									className="flex cursor-pointer items-center justify-between text-neutral-400"
								>
									{item.label}
									<Switch.Root
										checked={values[item.key]}
										onCheckedChange={(checked) => onChange(item.key, checked)}
										className="relative flex h-5 w-8 shrink-0 cursor-pointer rounded-full bg-white/15 p-0.5 transition-colors duration-150 outline-none focus-visible:ring-2 focus-visible:ring-white/50 data-checked:bg-white"
									>
										<Switch.Thumb className="size-4 rounded-full bg-white transition-[translate,background-color] duration-150 ease-out data-checked:translate-x-3 data-checked:bg-neutral-950" />
									</Switch.Root>
								</label>
							))}
						</div>
					</Popover.Popup>
				</Popover.Positioner>
			</Popover.Portal>
		</Popover.Root>
	);
}
