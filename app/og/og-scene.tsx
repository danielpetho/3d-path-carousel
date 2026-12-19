"use client";

import { Canvas, useThree } from "@react-three/fiber";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import type { PerspectiveCamera } from "three";
import { PRESENTATION_CAMERA } from "@/editor/camera";
import { settingsToOptions } from "@/editor/export-code";
import { buildPath, initialPoints } from "@/editor/path";
import { DEFAULT_SETTINGS } from "@/editor/persistence";
import { useDemoImages } from "@/lib/use-demo-images";
import { CarouselScene, samplePath } from "@/path-carousel/path-carousel";

export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;

/**
 * Crops the landing camera's view instead of moving the camera, so the path keeps
 * the exact perspective it has on the page. `zoom` crops in (the path's ends leave
 * the frame), `x` and `y` pan the crop in frame widths and heights; a positive
 * `y` lowers the path.
 */
function Crop({ zoom, x, y }: { zoom: number; x: number; y: number }) {
	const camera = useThree((state) => state.camera) as PerspectiveCamera;
	useEffect(() => {
		const fullWidth = OG_WIDTH * zoom;
		const fullHeight = OG_HEIGHT * zoom;
		camera.lookAt(0, 0, 0);
		camera.setViewOffset(
			fullWidth,
			fullHeight,
			(fullWidth - OG_WIDTH) / 2 - x * OG_WIDTH,
			(fullHeight - OG_HEIGHT) / 2 - y * OG_HEIGHT,
			OG_WIDTH,
			OG_HEIGHT,
		);
		camera.updateProjectionMatrix();
	}, [camera, zoom, x, y]);
	return null;
}

/** Flat covers in the landing's grays, for when Are.na can't be reached. */
function placeholderImages() {
	const canvas = document.createElement("canvas");
	canvas.width = canvas.height = 64;
	const context = canvas.getContext("2d");
	if (!context) return [];
	return Array.from({ length: 24 }, (_, i) => {
		context.fillStyle = `hsl(${(i * 47) % 360} 45% ${45 + (i % 4) * 8}%)`;
		context.fillRect(0, 0, 64, 64);
		return canvas.toDataURL("image/png");
	});
}

function Scene() {
	const params = useSearchParams();
	const number = (key: string, fallback: number) => {
		const value = Number(params.get(key));
		return params.has(key) && Number.isFinite(value) ? value : fallback;
	};
	const zoom = number("zoom", 1.5);
	const x = number("x", 0);
	const y = number("y", 0);
	const title = params.get("title");
	const subtitle = params.get("subtitle");
	const placeholder = params.has("placeholder");

	const demo = useDemoImages();
	const [fallback, setFallback] = useState<string[]>([]);
	useEffect(() => {
		if (placeholder) setFallback(placeholderImages());
	}, [placeholder]);
	const images = placeholder ? fallback : demo;
	const [ready, setReady] = useState(false);

	const samples = useMemo(() => samplePath(buildPath(initialPoints())), []);
	const options = useMemo(
		() => ({ ...settingsToOptions(DEFAULT_SETTINGS), hover: false as const }),
		[],
	);

	return (
		<main
			data-ready={ready}
			className="relative overflow-hidden bg-white"
			style={{ width: OG_WIDTH, height: OG_HEIGHT }}
		>
			<Canvas
				camera={{ position: PRESENTATION_CAMERA, fov: 44 }}
				dpr={2}
				gl={{ antialias: true, preserveDrawingBuffer: true }}
				style={{ position: "absolute", inset: 0 }}
			>
				<Crop zoom={zoom} x={x} y={y} />
				<CarouselScene
					samples={samples}
					images={images}
					options={options}
					paused
					interactive={false}
					// The intro is ~2.7s; the screenshot waits for it to finish.
					onIntroStart={() => setTimeout(() => setReady(true), 3200)}
				/>
			</Canvas>
			{title && (
				<div
					className="absolute inset-x-0 flex flex-col items-center text-center font-[family-name:var(--font-ui)]"
					style={{ top: `${number("titleTop", 25)}%`, transform: "translateY(-50%)" }}
				>
					<h1
						className="font-medium tracking-tight text-[#2c2b2b]"
						style={{ fontSize: number("titleSize", 76), lineHeight: 1.1 }}
					>
						{title}
					</h1>
					{subtitle && (
						<p
							className="mt-4 max-w-[40rem] text-balance text-[#8c8b8b]"
							style={{ fontSize: number("subtitleSize", 26), lineHeight: 1.35 }}
						>
							{subtitle}
						</p>
					)}
				</div>
			)}
		</main>
	);
}

export function OgScene() {
	return (
		<Suspense fallback={null}>
			<Scene />
		</Suspense>
	);
}
