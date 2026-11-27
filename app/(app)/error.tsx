"use client";

import { useEffect } from "react";
import { Button } from "@src/components/ui/button";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return <main className="mx-auto max-w-xl p-8"><h1 className="text-xl font-semibold">This page couldn’t load</h1><p className="mt-2 text-muted-foreground">Your information is safe. Try again.</p><Button className="mt-5" onClick={reset}>Try again</Button></main>;
}
