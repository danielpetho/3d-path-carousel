// On Vercel this is the project's production domain, so it follows a custom
// domain as soon as one is added.
const productionHost = process.env.VERCEL_PROJECT_PRODUCTION_URL;

/** Canonical origin, no trailing slash. Server only. */
export const SITE_URL = (
	process.env.NEXT_PUBLIC_SITE_URL ??
	(productionHost ? `https://${productionHost}` : "http://localhost:3100")
).replace(/\/+$/, "");
export const GITHUB_URL = "https://github.com/danielpetho/3d-path-carousel";
export const AUTHOR_URL = "https://x.com/nonzeroexitcode";
