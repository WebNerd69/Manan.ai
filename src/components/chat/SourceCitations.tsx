"use client";

import type { z } from "zod";
import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { ChatSourcesSchema } from "@/app/types/events";
import { workspaceSourceHref } from "@src/lib/sourceCitation";

type Source = z.infer<typeof ChatSourcesSchema>["sources"][number];

export function SourceCitations({ sources }: { sources: Source[] }) {
    const [open, setOpen] = useState(false);
    if (sources.length === 0) return null;
    return (
        <div className="mb-2">
            <button type="button" aria-expanded={open} onClick={() => setOpen((value) => !value)} className="flex min-h-11 cursor-pointer items-center gap-2 text-xs text-muted-foreground">
                <span>From these sources</span>
                <ChevronDown aria-hidden="true" className={`size-3.5 transition-transform ${open ? "rotate-180" : ""}`} />
            </button>
            {open && <ul className="space-y-1 pb-2 pl-1">
                {sources.map((source, index) => (
                    <li key={`${source.outputId}-${index}`} className="text-xs text-muted-foreground">
                        <a href={workspaceSourceHref(source)} className="underline underline-offset-2 hover:text-foreground">
                            {source.title}
                        </a>
                        {source.section && <span> · {source.section}</span>}
                        {source.externalUrls.filter((url) => /^https?:\/\//iu.test(url)).map((url) => (
                            <a key={url} href={url} target="_blank" rel="noopener noreferrer" className="ml-2 underline underline-offset-2">Source link</a>
                        ))}
                    </li>
                ))}
            </ul>}
        </div>
    );
}
