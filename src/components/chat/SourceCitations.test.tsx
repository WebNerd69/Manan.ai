// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SourceCitations } from "./SourceCitations";

describe("SourceCitations", () => {
    it("starts collapsed and exposes a 44px expanded-state button", () => {
        render(<SourceCitations sources={[{ conversationId: "0123456789abcdef01234567", outputId: "output-1", title: "Doctor notes", section: "Medicine timing", externalUrls: ["https://example.org/source"] }]} />);
        const trigger = screen.getByRole("button", { name: /From these sources/i });
        expect(trigger.getAttribute("aria-expanded")).toBe("false");
        expect(trigger.className).toContain("min-h-11");
        expect(screen.queryByText("Medicine timing")).toBeNull();
        fireEvent.click(trigger);
        expect(trigger.getAttribute("aria-expanded")).toBe("true");
        const link = screen.getByRole("link", { name: "Source link" });
        expect(link.getAttribute("rel")).toBe("noopener noreferrer");
        expect(link.getAttribute("href")).toBe("https://example.org/source");
    });
});
