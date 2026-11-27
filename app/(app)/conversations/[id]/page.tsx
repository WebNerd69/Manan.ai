import type { Metadata } from "next";
import { ConversationWorkspace } from "@src/components/outputs/ConversationWorkspace";
export const metadata: Metadata = { title: "Conversation" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) { return <ConversationWorkspace id={(await params).id} />; }
