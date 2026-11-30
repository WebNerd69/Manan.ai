import { mkdir, writeFile } from "node:fs/promises";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { agentDescriptions, nodeNames } from "../graphs/nodeNames";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const imports: string[] = [];
const entries: string[] = [];

function categoryFor(name: string): string {
    if (
        name.startsWith("classroom") ||
        [
            "notesGenAgent",
            "classOverviewGenAgent",
            "lectureSummaryGenAgent",
            "relatedFormulaDerivationProviderAgent",
            "importantConceptsExplainerAgent",
            "infographicGeneratorAgent",
            "mindmapGenAgent",
            "flashcardGenAgent",
            "flowchartGenAgent",
            "graphGenAgent",
            "resourceGathererAgent",
            "videoResourceResearchAgent",
            "textResourceResearchAgent",
            "summarySynthesizerAgent",
        ].includes(name)
    )
        return "classroom";
    if (
        name.startsWith("workMeeting") ||
        ["meetingSummarizerAgent", "toDoListGenAgent"].includes(name)
    )
        return "workMeeting";
    if (
        name.startsWith("brainstorming") ||
        ["summaryGenAgent", "similarProductsResearcherAgent", "suggestionAgent"].includes(
            name,
        )
    )
        return "brainstorming";
    if (
        name.startsWith("dayToDay") ||
        [
            "summarizerAgent",
            "noteTakerAgent",
            "medicineResearchAgent",
            "thingsToRememberAgent",
            "listMakerAgent",
        ].includes(name)
    )
        return "dayToDay";
    if (name === "listenerNode") return "listener";
    if (name === "classifierNode") return "classifier";
    return "contextRetrieval";
}

function componentBase(name: string): string {
    if (name === "listenerNode") return "listener";
    if (name === "classifierNode") return "classifier";
    return name.replace(/(?:Agent|Node)$/u, "");
}

async function writeComponent(
    node: (typeof nodeNames)[number],
    base: string,
    folder: string,
    description: string,
): Promise<void> {
    const functionName = `run${base[0].toUpperCase()}${base.slice(1)}`;
    const schemaName = `${base[0].toUpperCase()}${base.slice(1)}Schema`;
    const promptName = `${base}Prompt`;
    const content = new Map<string, string>([
        [
            `${base}.prompt.ts`,
            `export const ${promptName} = ${JSON.stringify(description)};\n`,
        ],
        [
            `${base}.schema.ts`,
            `export { AgentResponseSchema as ${schemaName} } from "@/agents/shared/runAgent";\n`,
        ],
        [
            `${base}.agent.ts`,
            `import { executeAgentNode } from "@/agents/shared/runAgent";\nimport type { MainStateType, AgentNodeResult } from "@/graphs/state";\nimport { ${promptName} } from "./${base}.prompt";\n\nexport function ${functionName}(state: MainStateType): Promise<AgentNodeResult> {\n  return executeAgentNode("${node}", ${promptName}, state);\n}\n`,
        ],
        [
            `${base}.test.ts`,
            `import { describe, expect, it } from "vitest";\nimport { ${promptName} } from "./${base}.prompt";\n\ndescribe("${node}", () => {\n  it("defines a focused agent instruction", () => {\n    expect(${promptName}.length).toBeGreaterThan(10);\n  });\n});\n`,
        ],
        [
            "index.ts",
            `export * from "./${base}.agent";\nexport * from "./${base}.prompt";\nexport * from "./${base}.schema";\n`,
        ],
    ]);
    await mkdir(folder, { recursive: true });
    await Promise.all([...content].map(async ([file, text]) => {
        try { await writeFile(resolve(folder, file), text, { encoding: "utf8", flag: "wx" }); }
        catch (error) { if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error; }
    }));
}

async function main() {
for (const node of nodeNames) {
    const base = componentBase(node);
    const group =
        node === "classroomContextNode" || node === "workMeetingContextNode"
            ? "contextRetrieval"
            : categoryFor(node);
    const folder = resolve(root, "agents", group, base);
    const relativeAgent = relative(
        resolve(root, "graphs"),
        resolve(folder, `${base}.agent`),
    ).replaceAll("\\", "/");
    const functionName = `run${base[0].toUpperCase()}${base.slice(1)}`;
    imports.push(`import { ${functionName} } from "${relativeAgent}";`);
    entries.push(`    ${node}: ${functionName},`);

    // The microphone listener is a browser capture component and a pure transcript-quality node, not an LLM agent.
    if (node === "listenerNode") continue;
    await writeComponent(node, base, folder, agentDescriptions[node]);
}

const registry = [
    ...imports,
    "",
    'import type { AgentNodeResult, MainStateType } from "./state";',
    'import type { NodeName } from "./nodeNames";',
    "",
    "type AgentNode = (state: MainStateType) => Promise<AgentNodeResult>;",
    "export const agentNodeRegistry: Record<NodeName, AgentNode> = {",
    ...entries,
    "};",
    "",
].join("\n");
const registryPath = resolve(root, "graphs", "agentNodeRegistry.ts");
await mkdir(dirname(registryPath), { recursive: true });
await writeFile(registryPath, registry, "utf8");
process.stdout.write(
    `Generated ${nodeNames.length} graph registry entries; listener capture remains a non-LLM component.\n`,
);
}
void main();
