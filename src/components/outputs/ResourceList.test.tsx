// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ResourceList } from "./ResourceList";

describe("ResourceList", () => {
  it("renders only HTTP(S) sources as external resource links", () => {
    render(<ResourceList sources={["https://docs.example.test/guide", "javascript:alert(1)", "file:///private.txt"]}/>);
    expect(screen.getByRole("link", { name: /docs\.example\.test\/guide/u }).getAttribute("rel")).toBe("noopener noreferrer");
    expect(screen.getAllByRole("link")).toHaveLength(1);
  });
});
