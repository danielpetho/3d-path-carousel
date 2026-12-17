"use client";

import type { CSSProperties } from "react";
import { CopyButton, icons } from "./copy-button";
import { Button } from "@/components/ui/button";

const line = (i: number) => ({ "--i": i }) as CSSProperties;

/**
 * Left-hand title and actions, placed like the design-kata playlist block.
 * `started` releases the staggered intro so it plays with the covers.
 */
export function IntroPanel({
	started,
	hidden,
	onCopyCode,
	onCopyPrompt,
	onEdit,
}: {
	started: boolean;
	hidden: boolean;
	onCopyCode: () => Promise<boolean>;
	onCopyPrompt: () => Promise<boolean>;
	onEdit: () => void;
}) {
	return (
		<section
			aria-label="3D Path Carousel"
			data-intro={started ? "started" : "waiting"}
			data-hidden={hidden}
			inert={hidden}
			className="absolute bottom-[8vh] left-6 z-[2] w-[min(350px,calc(100vw-48px))] font-[family-name:var(--font-funnel)] text-base text-neutral-800 transition-[opacity,visibility] duration-200 data-[hidden=true]:invisible data-[hidden=true]:opacity-0 motion-reduce:transition-none min-[761px]:top-1/2 min-[761px]:bottom-auto min-[761px]:left-[7vw] min-[761px]:w-max min-[761px]:-translate-y-1/2 min-[761px]:text-lg"
		>
			<h1 className="path-intro mb-4 font-normal min-[761px]:mb-5" style={line(0)}>
				3D Path Carousel
			</h1>
			<div className="flex flex-wrap gap-2">
				<CopyButton
					className="path-intro"
					style={line(1)}
					label="Copy code"
					icon={icons.code}
					onCopy={onCopyCode}
				/>
				<CopyButton
					className="path-intro"
					style={line(2)}
					label="Copy prompt"
					icon={icons.prompt}
					onCopy={onCopyPrompt}
				/>
				<Button
					variant="secondary"
					size="pill"
					className="path-intro"
					style={line(3)}
					onClick={onEdit}
					aria-keyshortcuts="d"
				>
					{icons.edit}
					Edit
					<kbd className="ml-0.5 hidden font-sans text-xs text-neutral-400 [@media(hover:hover)]:inline">
						D
					</kbd>
				</Button>
			</div>
		</section>
	);
}
