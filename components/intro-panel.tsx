"use client";

import type { CSSProperties, ReactNode } from "react";
import { CopyButton, icons } from "./copy-button";
import { Button } from "@/components/ui/button";
import { AUTHOR_URL, GITHUB_URL } from "@/lib/site";
import { NO_EDITOR_HIDDEN } from "@/lib/use-editor-allowed";

const line = (i: number) => ({ "--i": i }) as CSSProperties;

// Both actions look the same, sized like the editor toolbar's buttons:
// 32px tall, 8px corners, 16px icons, and one shared width.
const SOLID =
	"h-8 min-w-34 justify-center gap-1.5 rounded-[8px] border-[#2c2b2b] bg-[#2c2b2b] px-3 text-sm text-white hover:bg-[#373636] [&_svg]:size-4";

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
				className="path-intro text-xl font-medium tracking-tight text-[#060606] min-[761px]:text-2xl"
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
					className={`path-intro ${SOLID}`}
					style={line(2)}
					label="Copy prompt"
					aria-label="Copy a prompt that sets this up with your coding agent"
					icon={icons.prompt}
					onCopy={onCopyPrompt}
				/>
				<Button
					variant="default"
					size="pill"
					// No editor on phones.
					className={`path-intro ${SOLID} ${NO_EDITOR_HIDDEN}`}
					style={line(3)}
					onClick={onEdit}
					aria-keyshortcuts="d"
				>
					{icons.edit}
					Edit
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
					className="path-intro pointer-events-auto flex items-center gap-3 font-[family-name:var(--font-funnel)] text-[13px] text-[#8c8b8b]"
					style={line(4)}
				>
					<FooterLink href="/llms.txt">llms.txt</FooterLink>
					<FooterLink href={GITHUB_URL}>
						GitHub
						<svg
							aria-hidden
							viewBox="0 0 24 24"
							className="size-3"
							fill="none"
							stroke="currentColor"
							strokeWidth="2.5"
							strokeLinecap="round"
							strokeLinejoin="round"
						>
							<path d="M7 17 17 7M8 7h9v9" />
						</svg>
					</FooterLink>
					<span>
						Built by{" "}
						<a
							href={AUTHOR_URL}
							target="_blank"
							rel="noreferrer"
							className="text-[#2c2b2b] underline-offset-4 transition-colors hover:text-[#060606] hover:underline"
						>
							Daniel Petho
						</a>
					</span>
				</div>
			</footer>
		</>
	);
}

function FooterLink({ href, children }: { href: string; children: ReactNode }) {
	return (
		<a
			href={href}
			target="_blank"
			rel="noreferrer"
			className="inline-flex items-center gap-0.5 transition-colors hover:text-[#060606]"
		>
			{children}
		</a>
	);
}
