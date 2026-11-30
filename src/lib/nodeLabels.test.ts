import { describe, expect, it } from "vitest";
import { nodeNames } from "@/graphs/nodeNames";
import { nodeLabels } from "@src/lib/nodeLabels";

describe("frontend node labels", () => {
  it("has a readable label and description for every graph node", () => {
    expect(nodeNames).toHaveLength(47);
    for (const nodeId of nodeNames) {
      expect(nodeLabels[nodeId]?.label, `Missing label for ${nodeId}`).toBeTruthy();
      expect(nodeLabels[nodeId]?.description, `Missing description for ${nodeId}`).toBeTruthy();
      expect(nodeLabels[nodeId]?.group, `Missing group for ${nodeId}`).toBeTruthy();
    }
  });
});
