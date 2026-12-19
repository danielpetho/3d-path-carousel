// Screenshots the OG image variants from the dev-only /og page.
// Run `pnpm dev`, then `node scripts/og.mjs [out-dir] [--placeholder]`, and copy
// the one you want over app/opengraph-image.png and app/twitter-image.png.
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { createRequire } from "node:module";

// Playwright isn't a dependency: use a global install (NODE_PATH=$(npm root -g))
// or `pnpm dlx playwright`.
const { chromium } = createRequire(import.meta.url)("playwright");

const BASE = process.env.OG_BASE_URL ?? "http://localhost:3100";
const args = process.argv.slice(2);
const outDir = args.find((arg) => !arg.startsWith("--")) ?? "og";
const placeholder = args.includes("--placeholder");

const TITLE = "3D Marquee";

/** name → /og query. zoom crops the path's ends out; y > 0 lowers the path. */
const VARIANTS = {
	// The one in app/opengraph-image.png and app/twitter-image.png. titleTop
	// centers the title in the white space above the path (its top edge is at
	// ~67% of the frame in the middle).
	"3d-marquee": { zoom: 1.3, y: 0.1, title: TITLE, titleTop: 32.5, titleSize: 56 },
};

// OG_VARIANTS='{"name":{...}}' replaces the list above, for trying framings.
const variants = process.env.OG_VARIANTS
	? JSON.parse(process.env.OG_VARIANTS)
	: VARIANTS;
const only = process.env.OG_ONLY?.split(",");
await mkdir(outDir, { recursive: true });
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage({
	viewport: { width: 1200, height: 630 },
	deviceScaleFactor: 1,
});
for (const [name, params] of Object.entries(variants)) {
	if (only && !only.includes(name)) continue;
	const query = new URLSearchParams(
		Object.entries({ ...params, ...(placeholder ? { placeholder: "" } : {}) }).map(
			([key, value]) => [key, String(value)],
		),
	);
	await page.goto(`${BASE}/og?${query}`);
	await page.waitForSelector("main[data-ready=true]", { timeout: 120_000 });
	await page.evaluate(() => document.fonts.ready);
	// The Next dev badge.
	await page.addStyleTag({ content: "nextjs-portal { display: none !important; }" });
	const file = join(outDir, `${name}.png`);
	await page.locator("main").screenshot({ path: file });
	console.log(file);
}
await browser.close();
