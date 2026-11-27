import type { Metadata } from "next";
import { Recorder } from "@src/components/recording/Recorder";
export const metadata: Metadata = { title: "Record" };
export default function RecordPage() { return <Recorder />; }
