"use client";

import { Card, CardContent } from "@src/components/ui/card";
import { MarkdownView } from "./MarkdownView";

type Section = { title: string; content: string };

export function splitMarkdownSections(markdown: string): Section[] {
  const sections: Section[] = [];
  let current: Section | undefined;

  for (const line of markdown.split(/\r?\n/u)) {
    const heading = /^(#{1,3})\s+(.+?)\s*#*\s*$/u.exec(line);
    if (heading) {
      if (current) sections.push({ ...current, content: current.content.trim() });
      current = { title: heading[2], content: "" };
    } else if (current) {
      current.content += `${line}\n`;
    }
  }

  if (current) sections.push({ ...current, content: current.content.trim() });
  const hasContent = sections.some((section) => section.content.length > 0);
  if (!hasContent) return [];

  const leadingContent = markdown.split(/\r?\n/u).slice(0, markdown.split(/\r?\n/u).findIndex((line) => /^(#{1,3})\s+/u.test(line))).join("\n").trim();
  if (leadingContent) sections.unshift({ title: "Overview", content: leadingContent });
  return sections.filter((section) => section.content.length > 0);
}

export function MarkdownSections({ markdown }: { markdown: string }) {
  const sections = splitMarkdownSections(markdown);
  if (!sections.length) return <MarkdownView markdown={markdown} />;

  return <div className="grid gap-3 md:grid-cols-2">
    {sections.map((section, index) => <Card key={`${section.title}-${index}`} className="min-w-0">
      <CardContent className="p-4 sm:p-5">
        <h3 className="mb-3 text-sm font-semibold">{section.title}</h3>
        <MarkdownView markdown={section.content} />
      </CardContent>
    </Card>)}
  </div>;
}
