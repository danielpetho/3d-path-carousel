"use client";

import { Slider } from "@base-ui/react/slider";
import { Switch } from "@base-ui/react/switch";

export type CarouselSettings = {
	count: number;
	size: number;
	speed: number;
	loop: boolean;
	snap: boolean;
	rotation: number;
	imageDepth: number;
	roundness: number;
	glass: boolean;
	glassBlur: number;
	glassEdge: number;
	glassFade: number;
	glassSheen: number;
};

type NumberKey = {
	[K in keyof CarouselSettings]: CarouselSettings[K] extends number ? K : never;
}[keyof CarouselSettings];
type BooleanKey = {
	[K in keyof CarouselSettings]: CarouselSettings[K] extends boolean
		? K
		: never;
}[keyof CarouselSettings];

type Control =
	| {
			kind: "slider";
			key: NumberKey;
			label: string;
			min: number;
			max: number;
			step: number;
			digits: number;
			unit?: string;
			/** Greyed out while this switch is off. */
			needs?: BooleanKey;
	  }
	| { kind: "switch"; key: BooleanKey; label: string };

const SECTIONS: { title: string; controls: Control[] }[] = [
	{
		title: "Carousel",
		controls: [
			{ kind: "slider", key: "count", label: "Cards", min: 1, max: 300, step: 1, digits: 0 },
			{ kind: "slider", key: "speed", label: "Speed", min: -4, max: 4, step: 0.1, digits: 1 },
			{ kind: "switch", key: "loop", label: "Closed path" },
			{ kind: "switch", key: "snap", label: "Snap to grid" },
		],
	},
	{
		title: "Card",
		controls: [
			{ kind: "slider", key: "size", label: "Size", min: 0.2, max: 2, step: 0.05, digits: 2 },
			{ kind: "slider", key: "rotation", label: "Rotation", min: -180, max: 180, step: 1, digits: 0, unit: "°" },
			{ kind: "slider", key: "imageDepth", label: "Thickness", min: 0, max: 0.3, step: 0.005, digits: 3 },
			{ kind: "slider", key: "roundness", label: "Roundness", min: 0, max: 0.45, step: 0.01, digits: 2 },
		],
	},
	{
		title: "Glass",
		controls: [
			{ kind: "switch", key: "glass", label: "Frosted glass" },
			{ kind: "slider", key: "glassBlur", label: "Frost", min: 0, max: 7, step: 0.1, digits: 1, needs: "glass" },
			{ kind: "slider", key: "glassEdge", label: "Edge", min: 0, max: 0.5, step: 0.01, digits: 2, needs: "glass" },
			{ kind: "slider", key: "glassFade", label: "Fade", min: 0, max: 1, step: 0.01, digits: 2, needs: "glass" },
			{ kind: "slider", key: "glassSheen", label: "Sheen", min: 0, max: 1, step: 0.01, digits: 2, needs: "glass" },
		],
	},
];

export type SettingChange = <K extends keyof CarouselSettings>(
	key: K,
	value: CarouselSettings[K],
) => void;

// Styled after DialKit's dark controls: a filled 36px field with the label and
// value inside it, and a thin handle that shows on hover or while dragging.
function SettingSlider({
	label,
	value,
	min,
	max,
	step,
	digits,
	unit,
	disabled,
	onChange,
}: {
	label: string;
	value: number;
	min: number;
	max: number;
	step: number;
	digits: number;
	unit?: string;
	disabled: boolean;
	onChange: (value: number) => void;
}) {
	const percent = max > min ? ((value - min) / (max - min)) * 100 : 0;
	// The handle fades back where it would sit on the label or value.
	const crowded = percent < 30 || percent > 78;
	return (
		<Slider.Root
			value={value}
			min={min}
			max={max}
			step={step}
			disabled={disabled}
			thumbAlignment="edge"
			onValueChange={(next) => onChange(next)}
			className="group/slider transition-opacity duration-150 data-disabled:opacity-35"
		>
			<Slider.Control className="relative flex h-9 cursor-pointer touch-none items-center overflow-hidden rounded-lg bg-[#2c2b2b] select-none group-data-disabled/slider:cursor-not-allowed has-[:focus-visible]:outline-2 has-[:focus-visible]:-outline-offset-2 has-[:focus-visible]:outline-white/50">
				{/* Base UI sets an inline relative position; the track has to fill the field. */}
				<Slider.Track className="absolute! inset-0">
					<div aria-hidden className="pointer-events-none absolute inset-0">
						{Array.from({ length: 9 }, (_, i) => (
							<span
								// biome-ignore lint/suspicious/noArrayIndexKey: fixed marks.
								key={i}
								style={{ left: `${(i + 1) * 10}%` }}
								className="absolute top-1/2 h-2 w-px -translate-x-1/2 -translate-y-1/2 rounded-full bg-transparent transition-colors duration-200 group-hover/slider:bg-[#464343] group-data-dragging/slider:bg-[#464343]"
							/>
						))}
					</div>
					<Slider.Indicator className="absolute! inset-y-0 h-full! bg-[#373636] transition-colors duration-150 group-hover/slider:bg-[#464343] group-data-dragging/slider:bg-[#464343]" />
					<Slider.Thumb
						aria-label={label}
						data-crowded={crowded}
						className="h-5 w-[3px] scale-x-25 rounded-full bg-[#f4f4f4] opacity-0 outline-none transition-[opacity,scale] duration-150 ease-out group-hover/slider:scale-x-100 group-hover/slider:opacity-50 group-data-dragging/slider:scale-x-100 group-data-dragging/slider:opacity-90 data-[crowded=true]:scale-y-75 data-[crowded=true]:opacity-10! group-data-disabled/slider:opacity-0!"
					/>
				</Slider.Track>
				<Slider.Label className="pointer-events-none relative truncate pl-2.5 text-[13px] font-medium text-[#888]">
					{label}
				</Slider.Label>
				<span className="pointer-events-none relative ml-auto shrink-0 pr-3 pl-2 font-[system-ui] text-xs font-medium text-[#888] tabular-nums transition-colors duration-150 group-hover/slider:text-[#f4f4f4] group-data-dragging/slider:text-[#f4f4f4]">
					{value.toFixed(digits)}
					{unit}
				</span>
			</Slider.Control>
		</Slider.Root>
	);
}

function SettingToggle({
	label,
	checked,
	onChange,
}: {
	label: string;
	checked: boolean;
	onChange: (checked: boolean) => void;
}) {
	return (
		// biome-ignore lint/a11y/noLabelWithoutControl: the switch inside is the control.
		<label
			data-checked={checked}
			className="group/toggle flex h-9 cursor-pointer items-center justify-between rounded-lg bg-[#2c2b2b] pr-2 pl-2.5 select-none transition-colors duration-150 hover:bg-[#333232] has-[:focus-visible]:outline-2 has-[:focus-visible]:-outline-offset-2 has-[:focus-visible]:outline-white/50"
		>
			<span className="text-[13px] font-medium text-[#888] transition-colors duration-150 group-data-[checked=true]/toggle:text-[#f4f4f4]">
				{label}
			</span>
			<Switch.Root
				checked={checked}
				onCheckedChange={onChange}
				className="relative h-5 w-9 shrink-0 cursor-pointer rounded-[10px] bg-[#373636] outline-none transition-colors duration-200 data-checked:bg-[#696969]"
			>
				<Switch.Thumb className="absolute top-0.5 left-0.5 size-4 rounded-full bg-[#f4f4f4] transition-[translate] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] data-checked:translate-x-4 motion-reduce:transition-none" />
			</Switch.Root>
		</label>
	);
}

/** The carousel settings, shown inside the toolbar when it grows open. */
export function SettingsPanel({
	values,
	onChange,
}: {
	values: CarouselSettings;
	onChange: SettingChange;
}) {
	return (
		<div className="flex flex-col gap-4 font-[family-name:var(--font-funnel)] text-sm text-[#f4f4f4]">
			{SECTIONS.map((section) => (
				<section key={section.title} className="flex flex-col gap-2">
					{section.title !== "Carousel" && (
						<h3 className="px-1 text-xs text-[#696969]">{section.title}</h3>
					)}
					<div className="grid gap-1.5 sm:grid-cols-2">
						{section.controls.map((control) =>
							control.kind === "slider" ? (
								<SettingSlider
									key={control.key}
									label={control.label}
									value={values[control.key]}
									min={control.min}
									max={control.max}
									step={control.step}
									digits={control.digits}
									unit={control.unit}
									disabled={control.needs ? !values[control.needs] : false}
									onChange={(value) => onChange(control.key, value)}
								/>
							) : (
								<SettingToggle
									key={control.key}
									label={control.label}
									checked={values[control.key]}
									onChange={(checked) => onChange(control.key, checked)}
								/>
							),
						)}
					</div>
				</section>
			))}
		</div>
	);
}
