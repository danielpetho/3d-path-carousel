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
// Text-only actions sized like the editor toolbar's buttons: 32px tall,
// 8px corners, one shared width. Prompt is ink, Edit light.
const BASE = "h-8 min-w-28 justify-center rounded-[8px] px-3 text-sm font-medium duration-200 ease-out";
const DARK = `${BASE} border-transparent bg-[#2c2b2b] text-white transition-[background-color,scale] hover:bg-[#2c2b2b]/92`;
const LIGHT = `${BASE} border-transparent bg-[#ebebeb] text-[#2c2b2b] transition-[background-color,scale] hover:bg-[#ebebeb]/60`;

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
			aria-label="3D Path Carousel"
			data-intro={started ? "started" : "waiting"}
			data-hidden={hidden}
			inert={hidden}
			className="pointer-events-none absolute inset-x-6 top-[28%] z-[2] flex flex-col -translate-y-1/2 items-center text-center font-[family-name:var(--font-funnel)] transition-[opacity,visibility] duration-200 data-[hidden=true]:invisible data-[hidden=true]:opacity-0 motion-reduce:transition-none"
		>
			<h1
				className="path-intro text-xl font-normal tracking-tight text-[#2c2b2b] min-[761px]:text-2xl"
				style={line(0)}
			>
				3D Path Carousel
			</h1>
			<p
				className="path-intro mt-2 max-w-[25rem] text-base leading-[1.2] text-balance text-[#8c8b8b]"
				style={line(1)}
			>
				Draw a path in 3D and the cards follow it. Then copy a prompt, and your
				coding agent sets it up in your project.
			</p>
			<div className="mt-6 flex flex-wrap justify-center gap-2 *:pointer-events-auto">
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
					className={`path-intro ${LIGHT} ${NO_EDITOR_HIDDEN}`}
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
					className="path-intro pointer-events-auto flex items-center gap-3 font-[family-name:var(--font-funnel)] text-[13px] text-[#2c2b2b]"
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
