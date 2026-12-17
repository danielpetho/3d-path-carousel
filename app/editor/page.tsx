import { redirect } from "next/navigation";

// The editor now lives on the home page (press D).
export default function EditorPage() {
	redirect("/");
}
