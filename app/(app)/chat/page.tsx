import type { Metadata } from "next";
import { ChatPage } from "@src/components/chat/ChatPage";
export const metadata: Metadata = { title: "Chat" };
export default function Page() {
    return <ChatPage />;
}
