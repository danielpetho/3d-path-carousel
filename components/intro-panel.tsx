"use client";

import type { CSSProperties } from "react";
import { CopyButton, icons } from "./copy-button";
import { Button } from "@/components/ui/button";
import { GITHUB_URL } from "@/lib/site";
import { NO_EDITOR_HIDDEN } from "@/lib/use-editor-allowed";

const line = (i: number) => ({ "--i": i }) as CSSProperties;

// The two button looks here: solid black, or a black outline with a black label.
const SOLID = "border-black bg-black text-white hover:bg-neutral-800";
const OUTLINE = "border-black bg-transparent text-black hover:bg-black/5";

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
		<section
			aria-label="3D Path Carousel"
			data-intro={started ? "started" : "waiting"}
			data-hidden={hidden}
			inert={hidden}
			className="pointer-events-none absolute inset-x-6 top-[28%] z-[2] flex flex-col -translate-y-1/2 items-center text-center font-[family-name:var(--font-funnel)] transition-[opacity,visibility] duration-200 data-[hidden=true]:invisible data-[hidden=true]:opacity-0 motion-reduce:transition-none"
		>
			<h1
				className="path-intro text-xl font-medium tracking-tight text-neutral-950 min-[761px]:text-2xl"
				style={line(0)}
			>
				3D Path Carousel
			</h1>
			<p
				className="path-intro mt-2 max-w-[25rem] text-base leading-[1.2] text-balance text-neutral-500"
				style={line(1)}
			>
				Draw a path in 3D and the cards follow it. Then copy a prompt, and your
				coding agent sets it up in your project.
			</p>
			<div className="mt-6 flex flex-wrap justify-center gap-2 *:pointer-events-auto">
				<CopyButton
					variant="default"
					className={`path-intro ${SOLID}`}
					style={line(2)}
					label="Copy prompt"
					aria-label="Copy a prompt that sets this up with your coding agent"
					icon={icons.prompt}
					onCopy={onCopyPrompt}
				/>
				<Button
					variant="outline"
					size="pill"
					className={`path-intro ${OUTLINE}`}
					style={line(3)}
					render={
						// biome-ignore lint/a11y/useAnchorContent: the Button supplies the content.
						<a href={GITHUB_URL} target="_blank" rel="noreferrer" />
					}
					nativeButton={false}
				>
					{icons.github}
					GitHub
				</Button>
				<Button
					variant="outline"
					size="pill"
					// No editor on phones.
					className={`path-intro ${OUTLINE} ${NO_EDITOR_HIDDEN}`}
					style={line(4)}
					onClick={onEdit}
					aria-keyshortcuts="d"
				>
					{icons.edit}
					Edit
				</Button>
			</div>
		</section>
	);
}
