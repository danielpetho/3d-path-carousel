import { EditorApp } from "@/editor/editor-app";
import { carouselSource, promptSource } from "@/lib/sources";

export default function Home() {
	return <EditorApp prompt={promptSource()} source={carouselSource()} />;
}
