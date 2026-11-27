import type { Metadata } from "next";
import { Dashboard } from "@src/components/conversations/Dashboard";
export const metadata: Metadata = { title: "Dashboard" };
export default function DashboardPage() { return <Dashboard />; }
