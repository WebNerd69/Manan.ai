import { ExternalLink } from "lucide-react";
import { Card, CardContent } from "@src/components/ui/card";

function safeHttpUrl(value: string): URL | undefined {
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) ? url : undefined;
  } catch {
    return undefined;
  }
}

export function ResourceList({ sources }: { sources: string[] }) {
  const resources = sources.map((source) => safeHttpUrl(source)).filter((source): source is URL => Boolean(source));
  if (!resources.length) return null;

  return <section className="mt-6 border-t pt-5" aria-labelledby="research-sources-title">
    <h3 id="research-sources-title" className="mb-3 text-sm font-semibold">Research sources</h3>
    <ul className="grid gap-2 sm:grid-cols-2">
      {resources.map((url, index) => <li key={`${url.toString()}-${index}`}>
        <Card className="h-full"><CardContent className="p-3">
          <a href={url.toString()} target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-start justify-between gap-3 text-sm font-medium text-primary underline-offset-4 hover:underline">
            <span className="break-all">{url.hostname}{url.pathname === "/" ? "" : url.pathname}</span><ExternalLink className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          </a>
        </CardContent></Card>
      </li>)}
    </ul>
  </section>;
}
