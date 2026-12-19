"use client";

import type { CSSProperties } from "react";
import { ArrowUpRight01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { CopyButton } from "./copy-button";
import { Button } from "@/components/ui/button";
import { AUTHOR_URL, GITHUB_URL } from "@/lib/site";
import { NO_EDITOR_HIDDEN } from "@/lib/use-editor-allowed";

const line = (i: number) => ({ "--i": i }) as CSSProperties;

// The landing uses three colors on white: ink #2c2b2b, muted #8c8b8b and
// light #ebebeb. Hovers lighten the fill instead of adding shades.
// Text-only actions: 40px tall, 10px corners, Both share one width so the
// stack reads as an even column; Prompt is ink, Edit a ghost that fills light gray on hover.
const BASE = "h-10 min-w-32 justify-center rounded-[10px] px-4 text-[15px] font-[450] duration-200 ease-out";
const DARK = `${BASE} border-transparent bg-[#2c2b2b] text-white transition-[background-color,scale] hover:bg-[#2c2b2b]/92`;
const GHOST = `${BASE} border-transparent bg-transparent text-[#2c2b2b] transition-[background-color,scale] hover:bg-[#ebebeb]`;

/**
 * Title and actions centered in the space under the carousel, which takes
 * the top 60%. Only the buttons take the pointer, so cards can still be dragged.
 * `started` releases the staggered intro so it plays with the covers.
 */
export function IntroPanel({
	started,
	hidden,
	onCopyPrompt,
	onEdit,
}: {
	started: boolean;
	hidden: boolean;
	onCopyPrompt: () => Promise<boolean>;
	onEdit: () => void;
}) {
	return (
		<>
		<section
			aria-label="3D Path Marquee"
			data-intro={started ? "started" : "waiting"}
			data-hidden={hidden}
			inert={hidden}
			className="pointer-events-none absolute inset-x-6 top-[31%] z-[2] flex flex-col -translate-y-1/2 items-center text-center font-[family-name:var(--font-ui)] transition-[opacity,visibility] duration-200 data-[hidden=true]:invisible data-[hidden=true]:opacity-0 motion-reduce:transition-none"
		>
			<h1
				className="path-intro text-[34px] leading-tight font-semibold tracking-tight text-[#2c2b2b] min-[761px]:text-[44px]"
				style={line(0)}
			>
				3D Path Marquee
			</h1>
			<p
				className="path-intro mt-3 max-w-[20rem] text-base leading-[1.4] text-balance text-[#8c8b8b]"
				style={line(1)}
			>
				Shape and tune the marquee here, then let your agent set it up in your
				project.
			</p>
			<div className="mt-6 flex flex-wrap justify-center gap-1 *:pointer-events-auto">
				<CopyButton
					variant="default"
					className={`path-intro ${DARK}`}
					style={line(2)}
					label="Copy prompt"
					aria-label="Copy a prompt that sets this up with your coding agent"
					onCopy={onCopyPrompt}
				/>
				<Button
					variant="default"
					size="pill"
					// No editor on phones.
					className={`path-intro ${GHOST} ${NO_EDITOR_HIDDEN}`}
					style={line(3)}
					onClick={onEdit}
					aria-keyshortcuts="d"
				>
					Edit path
				</Button>
			</div>
		</section>
			{/* A wrapper, so the intro animation's translate leaves the centering alone. */}
			<footer
				data-intro={started ? "started" : "waiting"}
				data-hidden={hidden}
				inert={hidden}
				className="pointer-events-none absolute inset-x-0 bottom-4 z-[2] flex justify-center transition-[opacity,visibility] duration-200 data-[hidden=true]:invisible data-[hidden=true]:opacity-0 motion-reduce:transition-none sm:bottom-5"
			>
				<div
					className="path-intro pointer-events-auto flex items-center gap-3 font-[family-name:var(--font-ui)] text-sm text-[#2c2b2b]"
					style={line(4)}
				>
					<a
						href={GITHUB_URL}
						target="_blank"
						rel="noreferrer"
						className="inline-flex items-center gap-0.5 underline-offset-4 outline-none transition-colors hover:text-[#8c8b8b] focus-visible:underline"
					>
						GitHub
						<HugeiconsIcon
							icon={ArrowUpRight01Icon}
							className="size-3.5"
							strokeWidth={2}
							aria-hidden
						/>
					</a>
					<span className="text-[#8c8b8b]">
						Built by{" "}
						<a
							href={AUTHOR_URL}
							target="_blank"
							rel="noreferrer"
							className="text-[#2c2b2b] underline-offset-4 outline-none transition-colors hover:text-[#8c8b8b] focus-visible:underline"
						>
							Daniel
						</a>
					</span>
				</div>
			</footer>
		</>
	);
}
