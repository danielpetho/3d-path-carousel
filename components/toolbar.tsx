"use client";

import { Toolbar as ToolbarPrimitive } from "@base-ui/react/toolbar";
import { Cursor02Icon, PenTool03Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import { cn } from "cn";
import {
	type ComponentProps,
	createContext,
	type ReactNode,
	use,
	useEffect,
	useRef,
	useState,
} from "react";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import {
	Tooltip,
	TooltipContent,
	TooltipProvider,
	TooltipTrigger,
} from "@/components/ui/tooltip";

/** "hand" and "orbit" have no buttons: they are borrowed while Space or Option is held. */
export type Tool = "move" | "pen" | "hand" | "orbit";

const TOOLS: {
	id: Exclude<Tool, "hand" | "orbit">;
	label: string;
	key: string;
	icon: IconSvgElement;
}[] = [
	{ id: "move", label: "Move", key: "V", icon: Cursor02Icon },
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

export type ToolbarPanel = { id: string; label: string; content: ReactNode };

/**
 * The editor's single control bar: tools first, then whatever is passed in.
 * Panels live inside the same black shape: opening one grows the bar upward to
 * fit it, switching cross-fades the content while the height follows, and
 * Escape or a click outside closes it.
 */
export function Toolbar({
	tool,
	onChange,
	active,
	children,
	panels = [],
	openPanel = null,
	onPanelClose,
}: {
	tool: Tool;
	onChange: (tool: Tool) => void;
	active: boolean;
	children?: ReactNode;
	panels?: ToolbarPanel[];
	/** The id of the open panel, or null when the bar is collapsed. */
	openPanel?: string | null;
	onPanelClose?: () => void;
}) {
	const root = useRef<HTMLDivElement>(null);
	const panelOpen = openPanel !== null;
	// The last panel stays shown while the bar shrinks closed.
	const [shown, setShown] = useState(openPanel);
	if (openPanel && openPanel !== shown) setShown(openPanel);
	// The bar's height follows whichever panel is in the flow.
	const content = useRef<HTMLDivElement>(null);
	const [contentHeight, setContentHeight] = useState(0);
	useEffect(() => {
		const element = content.current;
		if (!element) return;
		const observer = new ResizeObserver(() =>
			setContentHeight(element.offsetHeight),
		);
		observer.observe(element);
		return () => observer.disconnect();
	}, []);
	useEffect(() => {
		if (!panelOpen || !onPanelClose) return;
		const down = (event: PointerEvent) => {
			if (!root.current?.contains(event.target as Node)) onPanelClose();
		};
		const key = (event: KeyboardEvent) => {
			if (event.key !== "Escape") return;
			event.stopPropagation();
			onPanelClose();
		};
		window.addEventListener("pointerdown", down, true);
		window.addEventListener("keydown", key, true);
		return () => {
			window.removeEventListener("pointerdown", down, true);
			window.removeEventListener("keydown", key, true);
		};
	}, [panelOpen, onPanelClose]);
	return (
		<ToolbarActive value={active}>
			<TooltipProvider delay={300}>
				<div
					ref={root}
					className="rounded-xl bg-neutral-950 shadow-[0_4px_16px_-4px_rgb(0_0_0/0.3)]"
				>
					{panels.length > 0 && (
						// w-0 min-w-full: the buttons set the width, panels only add height.
						<div
							style={{ height: panelOpen ? contentHeight : 0 }}
							className="w-0 min-w-full overflow-hidden transition-[height] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
						>
							<div ref={content} className="relative">
								{panels.map((panel) => {
									const current = panel.id === shown;
									const visible = current && panelOpen;
									return (
										<div
											key={panel.id}
											id={panel.id}
											role="group"
											aria-label={panel.label}
											inert={!visible}
											data-current={current}
											data-visible={visible}
											// The current panel sets the height; the others sit on top of it while they fade.
											className="max-h-[min(60dvh,440px)] translate-y-1 scale-[0.98] overflow-y-auto overscroll-contain px-3 pt-3.5 pb-3 opacity-0 blur-[4px] transition-[opacity,filter,translate,scale] duration-200 ease-out [scrollbar-color:rgb(255_255_255/0.15)_transparent] [scrollbar-width:thin] data-[current=false]:absolute data-[current=false]:inset-x-0 data-[current=false]:top-0 data-[visible=true]:translate-y-0 data-[visible=true]:scale-100 data-[visible=true]:opacity-100 data-[visible=true]:blur-none data-[visible=true]:delay-75 motion-reduce:transition-none"
										>
											{panel.content}
										</div>
									);
								})}
								<div className="mx-2 h-px bg-white/10" />
							</div>
						</div>
					)}
					<ToolbarPrimitive.Root
						aria-label="Editor"
						className="flex items-center gap-0.5 p-1"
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
				</div>
			</TooltipProvider>
		</ToolbarActive>
	);
}
