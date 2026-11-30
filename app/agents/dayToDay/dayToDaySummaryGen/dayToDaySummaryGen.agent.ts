import { AgentOutputSchema } from "@/graphs/state";
import { invokeAgent } from "@/agents/shared/runAgent";
import { saveAgentOutput } from "@/repositories/outputs.repository";
import type { MainStateType, AgentNodeResult } from "@/graphs/state";
import { dayToDaySummaryGenPrompt } from "./dayToDaySummaryGen.prompt";
import { DayToDaySummarySchema } from "./dayToDaySummaryGen.schema";

const section = (value: string) => value.trim() || "Not mentioned";
export function formatDayToDaySummary(value: unknown) {
  const summary = DayToDaySummarySchema.parse(value);
  return `# Day summary\n\n## What happened\n${section(summary.whatHappened)}\n\n## What was decided or advised\n${section(summary.whatWasDecidedOrAdvised)}\n\n## What happens next\n${section(summary.whatHappensNext)}`;
}
export async function runDayToDaySummaryGen(state: MainStateType): Promise<AgentNodeResult> {
  const response = await invokeAgent("dayToDaySummaryGenAgent", dayToDaySummaryGenPrompt, state, DayToDaySummarySchema);
  const structured = DayToDaySummarySchema.parse(response.structured);
  const output = AgentOutputSchema.parse({
    ...response,
    nodeId: "dayToDaySummaryGenAgent",
    title: "Day summary",
    markdown: formatDayToDaySummary(structured),
    structured,
    language: state.outputLanguage,
    attempt: (state.retryCount.dayToDay ?? 0) + 1,
  });
  await saveAgentOutput({ userId: state.userId, conversationId: state.conversationId, runId: state.runId, category: "dayToDay", output });
  return { agentOutputs: { dayToDaySummaryGenAgent: output } };
}
