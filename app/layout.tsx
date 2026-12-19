import "dialkit/styles.css";
import "./globals.css";
import type { Metadata, Viewport } from "next";
import { AUTHOR_URL, GITHUB_URL, SITE_URL } from "@/lib/site";

const title = "3D Marquee";
const description =
	"A marquee of images that travel along a 3D path. Edit the path here and copy the prompt for your agent, or add it to your project with shadcn and edit it there.";
const author = { name: "Daniel Petho", url: AUTHOR_URL };

// og:image and twitter:image come from app/opengraph-image.png and
// app/twitter-image.png (made with scripts/og.mjs); Next adds the tags itself.
export const metadata: Metadata = {
	metadataBase: new URL(SITE_URL),
	title: { default: title, template: `%s | ${title}` },
	description,
	applicationName: title,
	authors: [author],
	creator: author.name,
	publisher: author.name,
	keywords: [
		"3D marquee",
		"image marquee",
		"3D carousel",
		"bezier path",
		"React Three Fiber",
		"three.js",
		"shadcn registry",
		"path editor",
		"React component",
	],
	category: "technology",
	alternates: {
		canonical: "/",
		types: { "text/plain": [{ url: "/llms.txt", title: "LLMs index" }] },
	},
	openGraph: {
		type: "website",
		url: "/",
		siteName: title,
		title,
		description,
		locale: "en_US",
	},
	twitter: {
		card: "summary_large_image",
		title,
		description,
		creator: "@nonzeroexitcode",
		site: "@nonzeroexitcode",
	},
	robots: { index: true, follow: true },
};

export const viewport: Viewport = {
	themeColor: "#ffffff",
	colorScheme: "light",
};

// Structured data so search engines know what the page is and who made it.
const jsonLd = {
	"@context": "https://schema.org",
	"@type": "SoftwareSourceCode",
	name: title,
	description,
	url: SITE_URL,
	codeRepository: GITHUB_URL,
	programmingLanguage: ["TypeScript", "React"],
	license: "https://opensource.org/licenses/MIT",
	author: {
		"@type": "Person",
		name: author.name,
		url: AUTHOR_URL,
		sameAs: [AUTHOR_URL, "https://github.com/danielpetho"],
	},
};

export default function RootLayout({
	children,
}: Readonly<{ children: React.ReactNode }>) {
	return (
		<html lang="en">
			<head>
				<link rel="me" href={AUTHOR_URL} />
				{/* Switzer from Fontshare: the variable font, so weights like 450 work. */}
				<link rel="preconnect" href="https://api.fontshare.com" crossOrigin="" />
				<link
					rel="stylesheet"
					href="https://api.fontshare.com/v2/css?f[]=switzer@1&display=swap"
				/>
			</head>
			<body className="font-[family-name:var(--font-ui)] antialiased">
				<script
					type="application/ld+json"
					// biome-ignore lint/security/noDangerouslySetInnerHtml: static JSON-LD built above.
					dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
				/>
				{children}
			</body>
		</html>
	);
}
