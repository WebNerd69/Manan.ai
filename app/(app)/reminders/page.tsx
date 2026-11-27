import type { Metadata } from "next";
import { RemindersPage } from "@src/components/reminders/RemindersPage";
export const metadata: Metadata = { title: "Reminders" };
export default function Page() { return <RemindersPage />; }
