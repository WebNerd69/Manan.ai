import { describe, expect, it } from "vitest";
import { splitMarkdownSections } from "./MarkdownSections";

describe("splitMarkdownSections", () => {
  it("turns generated headings into titled content sections without changing their text", () => {
    expect(splitMarkdownSections("## Pros\n- Fast setup\n\n## Cons\n- Limited offline use")).toEqual([
      { title: "Pros", content: "- Fast setup" },
      { title: "Cons", content: "- Limited offline use" },
    ]);
  });

  it("keeps leading agent content as an overview and leaves unsectioned markdown to the fallback", () => {
    expect(splitMarkdownSections("Useful tools were discussed.\n\n## Options\n- Tool A")).toEqual([
      { title: "Overview", content: "Useful tools were discussed." },
      { title: "Options", content: "- Tool A" },
    ]);
    expect(splitMarkdownSections("A concise note without headings.")).toEqual([]);
  });
});
