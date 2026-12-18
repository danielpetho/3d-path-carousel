// On Vercel this is the project's production domain, so it follows a custom
// domain as soon as one is added.
const productionHost = process.env.VERCEL_PROJECT_PRODUCTION_URL;

/**
 * Canonical origin, no trailing slash. Server only. Off Vercel (local dev) it
 * falls back to the live site, so a prompt copied from localhost still points
 * agents at a file they can download.
 */
export const SITE_URL = (
	process.env.NEXT_PUBLIC_SITE_URL ??
	`https://${productionHost ?? "3d-path-carousel.vercel.app"}`
).replace(/\/+$/, "");
export const GITHUB_URL = "https://github.com/danielpetho/3d-path-carousel";
export const AUTHOR_URL = "https://x.com/nonzeroexitcode";
