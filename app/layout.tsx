import "dialkit/styles.css";
import "./globals.css";
import type { Metadata } from "next";
import { SITE_URL } from "@/lib/site";

const title = "Path Marquee";
const description =
	"Image cards that travel along a 3D path, with frosted glass edges and fog. Design your path in the editor, then copy a prompt that sets it up with your coding agent.";

export const metadata: Metadata = {
	metadataBase: new URL(SITE_URL),
	title: { default: title, template: `%s | ${title}` },
	description,
	authors: [{ name: "Daniel Petho", url: "https://x.com/nonzeroexitcode" }],
	creator: "Daniel Petho",
	alternates: {
		canonical: "/",
		types: { "text/plain": [{ url: "/llms.txt", title: "LLMs index" }] },
	},
	openGraph: { type: "website", url: "/", siteName: title, title, description },
	twitter: { card: "summary_large_image", title, description, creator: "@danielpetho" },
};

export default function RootLayout({
	children,
}: Readonly<{ children: React.ReactNode }>) {
	return (
		<html lang="en">
			<head>
				{/* Switzer from Fontshare: the variable font, so weights like 450 work. */}
				<link rel="preconnect" href="https://api.fontshare.com" crossOrigin="" />
				<link
					rel="stylesheet"
					href="https://api.fontshare.com/v2/css?f[]=switzer@1&display=swap"
				/>
			</head>
			<body className="font-[family-name:var(--font-ui)] antialiased">{children}</body>
		</html>
	);
}
