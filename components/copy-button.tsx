"use client";

import {
	type ComponentProps,
	type ReactNode,
	useEffect,
	useRef,
	useState,
} from "react";
import {
	BubbleChatIcon,
	Cancel01Icon,
	Copy01Icon,
	GithubIcon,
	HelpCircleIcon,
	PencilEdit02Icon,
	Refresh01Icon,
	SlidersHorizontalIcon,
	Share03Icon,
	Tick02Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import { TextMorph } from "torph/react";
import { ToolbarButton } from "@/components/toolbar";
import { Button } from "@/components/ui/button";

const EASE = "cubic-bezier(0.19, 1, 0.22, 1)";
const COPIED_FOR = 1600;

// A class, not `size`: shadcn's button sizes any icon without one.
const icon = (svg: IconSvgElement, className = "size-4") => (
	<HugeiconsIcon
		icon={svg}
		className={className}
		strokeWidth={1.8}
		aria-hidden="true"
	/>
);
export const icons = {
	export: icon(Share03Icon),
	prompt: icon(BubbleChatIcon),
	edit: icon(PencilEdit02Icon),
	shortcuts: icon(HelpCircleIcon, "size-4.5"),
	reset: icon(Refresh01Icon, "size-4.5 -scale-x-100"),
	settings: icon(SlidersHorizontalIcon, "size-4.5"),
	close: icon(Cancel01Icon, "size-4.5"),
	copy: icon(Copy01Icon, "size-4.5"),
	github: icon(GithubIcon),
	check: icon(Tick02Icon),
};

/** Copies on click, then morphs its label to "Copied" and its icon to a check. */
export function CopyButton({
	label,
	icon,
	toolbar = false,
	onCopy,
	...props
}: Omit<ComponentProps<typeof Button>, "onClick" | "children"> & {
	label: string;
	/** Leave out for a text-only button. */
	icon?: ReactNode;
	/** Inside the editor toolbar: icon only, with the label as its tooltip. */
	toolbar?: boolean;
	onCopy: () => Promise<boolean>;
}) {
	const [copied, setCopied] = useState(false);
	const timeout = useRef<number | undefined>(undefined);
	useEffect(() => () => window.clearTimeout(timeout.current), []);
	const onClick = async () => {
		if (!(await onCopy())) return;
		setCopied(true);
		window.clearTimeout(timeout.current);
		timeout.current = window.setTimeout(() => setCopied(false), COPIED_FOR);
	};
	const swap = (shown: boolean) =>
		`col-start-1 row-start-1 transition-[opacity,scale,filter] duration-300 ease-[cubic-bezier(0.19,1,0.22,1)] motion-reduce:transition-none ${
			shown ? "opacity-100 scale-100 blur-0" : "opacity-0 scale-50 blur-[2px]"
		}`;
	const morph = (
		<TextMorph as="span" duration={500} ease={EASE}>
			{copied ? "Copied" : label}
		</TextMorph>
	);
	const content = (
		<>
			{/* The toolbar's icons are all 18px; the pill buttons keep 16px beside their text. */}
			{icon && (
				<span
					className={`grid place-items-center ${toolbar ? "[&_svg]:size-4" : ""}`}
					aria-hidden="true"
				>
					<span className={swap(!copied)}>{icon}</span>
					<span className={swap(copied)}>{icons.check}</span>
				</span>
			)}
			{!toolbar &&
				(icon ? (
					morph
				) : (
					// Text only: the label swaps for a check and "Copied" in the same spot.
					<span className="grid place-items-center">
						<span className={swap(!copied)}>{label}</span>
						<span
							className={`inline-flex items-center gap-1.5 ${swap(copied)}`}
							aria-hidden="true"
						>
							{icons.check}
							Copied
						</span>
					</span>
				))}
			<span className="sr-only" aria-live="polite">
				{copied ? `${label}: copied` : ""}
			</span>
		</>
	);
	return toolbar ? (
		<ToolbarButton
			tooltip={copied ? "Copied" : label}
			size="icon"
			className="px-0 sm:px-0"
			{...props}
			onClick={onClick}
		>
			{content}
		</ToolbarButton>
	) : (
		<Button
			variant="secondary"
			size="pill"
			aria-label={label}
			{...props}
			onClick={onClick}
		>
			{content}
		</Button>
	);
}
