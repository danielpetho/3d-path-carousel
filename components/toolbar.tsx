"use client";

import { Toolbar as ToolbarPrimitive } from "@base-ui/react/toolbar";
import {
	Cursor02Icon,
	HandIcon,
	PenTool03Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import { cn } from "cn";
import { type ComponentProps, createContext, type ReactNode, use } from "react";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import {
	Tooltip,
	TooltipContent,
	TooltipProvider,
	TooltipTrigger,
} from "@/components/ui/tooltip";

/** "orbit" has no button: it is only borrowed while Option is held. */
export type Tool = "move" | "hand" | "pen" | "orbit";

const TOOLS: { id: Exclude<Tool, "orbit">; label: string; key: string; icon: IconSvgElement }[] = [
	{ id: "move", label: "Move", key: "V", icon: Cursor02Icon },
	{ id: "hand", label: "Hand", key: "H", icon: HandIcon },
	{ id: "pen", label: "Pen", key: "P", icon: PenTool03Icon },
];

// False while the bar is hidden, so an open tooltip doesn't outlive it.
const ToolbarActive = createContext(true);

/** shadcn button that joins the toolbar's arrow-key navigation, with an optional tooltip. */
export function ToolbarButton({
	tooltip,
	shortcut,
	size = "lg",
	className,
	...props
}: ComponentProps<typeof Button> & { tooltip?: string; shortcut?: string }) {
	const active = use(ToolbarActive);
	const button = (
		<ToolbarPrimitive.Button
			render={
				<Button
					variant="ghost"
					size={size}
					className={cn(
						// Gray icons on black; hover lifts to white, pressed and selected get a faint fill.
						"min-w-9 px-2 text-neutral-400 hover:bg-white/8 hover:text-white active:bg-white/12 aria-expanded:bg-white/12 aria-expanded:text-white aria-pressed:bg-white/12 aria-pressed:text-white sm:px-2.5",
						className,
					)}
				/>
			}
			aria-label={shortcut ? `${tooltip} (${shortcut})` : tooltip}
			aria-keyshortcuts={shortcut?.toLowerCase()}
			{...props}
		/>
	);
	if (!tooltip) return button;
	return (
		<Tooltip disabled={!active}>
			<TooltipTrigger render={button} />
			<TooltipContent
				sideOffset={10}
				className="font-[family-name:var(--font-funnel)]"
			>
				{tooltip}
				{shortcut && <Kbd>{shortcut}</Kbd>}
			</TooltipContent>
		</Tooltip>
	);
}

export function ToolbarDivider() {
	return (
		<ToolbarPrimitive.Separator className="mx-1 h-5 w-px shrink-0 bg-white/15" />
	);
}

/** The editor's single control bar: tools first, then whatever is passed in. */
export function Toolbar({
	tool,
	onChange,
	active,
	children,
}: {
	tool: Tool;
	onChange: (tool: Tool) => void;
	active: boolean;
	children?: ReactNode;
}) {
	return (
		<ToolbarActive value={active}>
			<TooltipProvider delay={300}>
				<ToolbarPrimitive.Root
					aria-label="Editor"
					className="flex items-center gap-0.5 rounded-xl bg-neutral-950 p-1 shadow-[0_4px_16px_-4px_rgb(0_0_0/0.3)]"
				>
					{TOOLS.map((item) => (
						<ToolbarButton
							key={item.id}
							tooltip={item.label}
							shortcut={item.key}
							size="icon-lg"
							className="px-0 sm:px-0"
							aria-pressed={tool === item.id}
							onClick={() => onChange(item.id)}
						>
							<HugeiconsIcon
								icon={item.icon}
								className="size-4.5"
								strokeWidth={1.8}
							/>
						</ToolbarButton>
					))}
					{children}
				</ToolbarPrimitive.Root>
			</TooltipProvider>
		</ToolbarActive>
	);
}
