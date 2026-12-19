import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { OgScene } from "./og-scene";

// A 1200×630 frame of the landing scene, screenshotted into the OG images by
// scripts/og.mjs. Development only.
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function OgPage() {
	if (process.env.NODE_ENV === "production") notFound();
	return <OgScene />;
}
