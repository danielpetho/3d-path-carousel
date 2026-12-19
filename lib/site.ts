/**
 * Canonical origin, no trailing slash. Server only. Set NEXT_PUBLIC_SITE_URL to
 * move it (e.g. to a custom domain); otherwise it is the live site, so a prompt
 * copied from localhost still points agents at files they can download.
 */
export const SITE_URL = (
	process.env.NEXT_PUBLIC_SITE_URL ?? "https://3d-path-marquee.danielpetho.com"
).replace(/\/+$/, "");
export const GITHUB_URL = "https://github.com/danielpetho/3d-path-carousel";
export const AUTHOR_URL = "https://x.com/nonzeroexitcode";
