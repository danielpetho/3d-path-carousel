import { EditorApp } from "@/editor/editor-app";
import { promptSource } from "@/lib/sources";

export default function Home() {
	return <EditorApp prompt={promptSource()} />;
}
