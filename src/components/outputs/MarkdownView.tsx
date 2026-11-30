import ReactMarkdown from "react-markdown";
import { memo } from "react";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
export const MarkdownView = memo(function MarkdownView({ markdown }: { markdown: string }) {
  return <article className="prose prose-slate max-w-[70ch] dark:prose-invert prose-headings:font-semibold prose-p:leading-7 prose-a:text-primary"><ReactMarkdown remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[rehypeKatex]} skipHtml components={{ a: ({ href, children }) => href && /^https?:\/\//iu.test(href) ? <a href={href} target="_blank" rel="noopener noreferrer">{children}</a> : <span>{children}</span> }}>{markdown}</ReactMarkdown></article>;
});
