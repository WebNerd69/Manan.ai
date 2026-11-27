import { HumanMessage, SystemMessage } from "@langchain/core/messages";
import { END, START, StateGraph, interrupt } from "@langchain/langgraph";
import type { MongoDBSaver } from "@langchain/langgraph-checkpoint-mongodb";
import { z } from "zod";
import {
    MainState,
    AgentOutputSchema,
    type MainStateType,
    type AgentOutput,
} from "@/app//graphs/state";
import { agentNodeRegistry } from "@/app/graphs/agentNodeRegistry";
import {
    type ConversationCategory,
    type NodeName,
    agentDescriptions,
    nodeNames,
} from "@/app/graphs/nodeNames";
import { getEnv } from "@/app/config/env.config";
import { invokeModelWithFallback } from "@/app/setups/llm/gemini.setup";
import { executeResearchNode } from "@/app/agents/shared/runAgent";
import { getMongoDb } from "@/app/setups/db/mongodb.setup";
import {
    createReminder,
    type ReminderInput,
    flushPendingReminders,
    listReminders,
    undoReminder,
} from "@/app/services/reminders/reminders.service";
import { saveAgentOutput } from "@/app/repositories/outputs.repository";
import {
    addToAppContext,
    searchAppContext,
} from "@/app/services/appContext/appContext.service";
import { logger } from "@/app/types/lib/logger";

const ClassificationSchema = z.object({
    category: z.enum(["classroom", "workMeeting", "brainstorming", "dayToDay"]),
    confidence: z.number().min(0).max(1),
    rationale: z.string(),
});
const SubCategorySchema = z.object({
    subCategory: z.enum(["doctorsAppointment", "medicalShop", "economic"]),
    confidence: z.number().min(0).max(1),
    rationale: z.string(),
});
const ManagerVerdictSchema = z.object({
    satisfactory: z.boolean(),
    issues: z.array(z.object({ nodeId: z.string(), problem: z.string() })),
    redoInstructions: z.string(),
});
const MarkdownSchema = z.object({ title: z.string(), contextSummary: z.string() });
const DateItemsSchema = z.object({
    items: z.array(
        z.object({
            title: z.string(),
            dateISO: z.string().optional(),
            type: z.string(),
            sourceQuote: z.string(),
            ambiguous: z.boolean(),
        }),
    ),
});
const TasksSchema = z.object({
    tasks: z.array(
        z.object({
            task: z.string(),
            owner: z.string().optional(),
            due: z.string().optional(),
        }),
    ),
});

const classroomNodes: NodeName[] = [
    "classroomAgent",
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
    "classroomImportantDatesCollectorAgent",
    "classroomReminderSetterAgent",
    "classroomManagerAgent",
    "classroomMdMergerContextGenAgent",
    "summarySynthesizerAgent",
];
const workNodes: NodeName[] = [
    "workMeetingAgent",
    "meetingSummarizerAgent",
    "toDoListGenAgent",
    "workMeetingTechResearcherAgent",
    "workMeetingImportantDatesCollectorAgent",
    "workMeetingReminderSetterAgent",
    "workMeetingManagerAgent",
    "workMeetingMdMergerContextGenAgent",
];
const brainstormNodes: NodeName[] = [
    "brainstormingAgent",
    "summaryGenAgent",
    "brainstormingTechResearcherAgent",
    "similarProductsResearcherAgent",
    "suggestionAgent",
    "brainstormingManagerAgent",
    "brainstormingMdMergerContextGenAgent",
];
const dayNodes: NodeName[] = [
    "dayToDayClassifierAgent",
    "summarizerAgent",
    "noteTakerAgent",
    "medicineResearchAgent",
    "listMakerAgent",
    "dayToDayManagerAgent",
    "dayToDayMdMergerContextGenAgent",
];

function countWords(text: string): number {
    return text.trim().split(/\s+/u).filter(Boolean).length;
}

async function persistStructuredOutput(
    state: MainStateType,
    nodeId: NodeName,
    title: string,
    markdown: string,
    structured: unknown,
    flags: AgentOutput["flags"] = [],
): Promise<AgentOutput> {
    const attempt = (state.retryCount[state.category ?? ""] ?? 0) + 1;
    const output = AgentOutputSchema.parse({
        nodeId,
        title,
        markdown,
        structured,
        flags,
        sources: [],
        language: state.outputLanguage,
        attempt,
    });
    await saveAgentOutput({
        userId: state.userId,
        conversationId: state.conversationId,
        runId: state.runId,
        category: state.category,
        output,
        needsReview: state.status === "needs_review",
    });
    return output;
}

async function listenerNode(state: MainStateType) {
    const text = state.transcript.text;
    const words = countWords(text);
    const confidences = state.transcript.segments.flatMap((segment) =>
        segment.confidence === undefined ? [] : [segment.confidence],
    );
    const avgConfidence = confidences.length
        ? confidences.reduce((sum, value) => sum + value, 0) / confidences.length
        : undefined;
    const lowConfidenceSpans = state.transcript.segments
        .filter((segment) => (segment.confidence ?? 1) < 0.6)
        .map((segment) => segment.text);
    const quality = {
        wordCount: words,
        avgConfidence,
        lowConfidenceSpans,
        detectedLanguages: state.transcript.language ? [state.transcript.language] : [],
        noiseSuspected: avgConfidence !== undefined && avgConfidence < 0.5,
    };
    const transcript = { ...state.transcript, quality };
    const output = await persistStructuredOutput(
        state,
        "listenerNode",
        "Transcript quality",
        `Transcript contains ${words} words; average confidence ${avgConfidence?.toFixed(2) ?? "unknown"}.`,
        quality,
        lowConfidenceSpans.map((span) => ({
            type: "low_confidence" as const,
            text: span,
            reason: "Transcript segment confidence is below 0.6",
        })),
    );
    return {
        transcript,
        agentOutputs: { listenerNode: output },
        status:
            words < getEnv().MIN_TRANSCRIPT_WORDS
                ? ("insufficient_transcript" as const)
                : ("running" as const),
        flags: lowConfidenceSpans.map((span) => ({
            type: "low_confidence" as const,
            text: span,
            reason: "Transcript segment confidence is below 0.6",
        })),
    };
}

async function classifierNode(state: MainStateType) {
    const result = await invokeModelWithFallback("fast", async (model) =>
        model
            .withStructuredOutput(ClassificationSchema)
            .invoke([
                new SystemMessage(
                    "Classify the verbatim conversation into classroom, workMeeting, brainstorming, or dayToDay. Choose only from the transcript. Return a confidence from 0 to 1.",
                ),
                new HumanMessage(state.transcript.text),
            ]),
    );
    let category: ConversationCategory = state.categoryOverride ?? result.category;
    if (
        result.confidence < getEnv().CLASSIFIER_MIN_CONFIDENCE &&
        !state.categoryOverride
    ) {
        const resumed = interrupt({
            type: "classification:needs_category",
            candidates: [
                result.category,
                "classroom",
                "workMeeting",
                "brainstorming",
                "dayToDay",
            ],
            confidence: result.confidence,
        });
        const selected = z
            .enum(["classroom", "workMeeting", "brainstorming", "dayToDay"])
            .parse(resumed);
        category = selected;
    }
    const output = await persistStructuredOutput(
        state,
        "classifierNode",
        "Conversation classification",
        `Classified as ${category} (${Math.round(result.confidence * 100)}%).`,
        { ...result, category },
    );
    return {
        category,
        categoryConfidence: result.confidence,
        agentOutputs: { classifierNode: output },
        status: "running" as const,
    };
}

async function dayClassifierNode(state: MainStateType) {
    const result = await invokeModelWithFallback("fast", async (model) =>
        model
            .withStructuredOutput(SubCategorySchema)
            .invoke([
                new SystemMessage(
                    "Classify this day-to-day verbatim transcript as doctorsAppointment, medicalShop, or economic.",
                ),
                new HumanMessage(state.transcript.text),
            ]),
    );
    const output = await persistStructuredOutput(
        state,
        "dayToDayClassifierAgent",
        "Day-to-day category",
        `Subcategory: ${result.subCategory}.`,
        result,
    );
    return {
        subCategory: result.subCategory,
        agentOutputs: { dayToDayClassifierAgent: output },
    };
}

async function importantDatesNode(
    state: MainStateType,
    nodeId:
        | "classroomImportantDatesCollectorAgent"
        | "workMeetingImportantDatesCollectorAgent",
) {
    const result = await invokeModelWithFallback("fast", async (model) =>
        model.withStructuredOutput(DateItemsSchema).invoke([
            new SystemMessage(
                "Extract explicit important dates and deadlines from the transcript. Preserve sourceQuote exactly. Resolve relative dates only from recordedAt and userTimezone; mark ambiguous if the year or exact time cannot be resolved.",
            ),
            new HumanMessage(
                JSON.stringify({
                    transcript: state.transcript.text,
                    recordedAt: state.recordedAt,
                    userTimezone: state.userTimezone,
                }),
            ),
        ]),
    );
    const markdown = result.items.length
        ? result.items
              .map(
                  (item) =>
                      `- ${item.title}: ${item.dateISO ?? "Not mentioned"} (${item.type})${item.ambiguous ? " [ambiguous]" : ""}`,
              )
              .join("\n")
        : "Not mentioned";
    const output = await persistStructuredOutput(
        state,
        nodeId,
        "Important dates",
        markdown,
        result,
    );
    return { agentOutputs: { [nodeId]: output } };
}

async function reminderSetterNode(
    state: MainStateType,
    nodeId: "classroomReminderSetterAgent" | "workMeetingReminderSetterAgent",
    collectorId:
        | "classroomImportantDatesCollectorAgent"
        | "workMeetingImportantDatesCollectorAgent",
) {
    const raw = state.agentOutputs[collectorId]?.structured;
    const extracted = DateItemsSchema.safeParse(raw);
    const dates = extracted.success ? extracted.data.items : [];
    const reminders = await Promise.all(
        dates.map((item) =>
            createReminder(
                state.userId,
                state.conversationId,
                state.userTimezone,
                item satisfies ReminderInput,
            ),
        ),
    );
    const markdown = reminders.length
        ? reminders
              .map(
                  (item:any) =>
                      `- ${item.title}: ${item.status}${item.dateISO ? ` (${item.dateISO})` : ""}`,
              )
              .join("\n")
        : "No reminders to create.";
    const output = await persistStructuredOutput(
        state,
        nodeId,
        "Calendar reminders",
        markdown,
        { reminders },
    );
    return { reminders, agentOutputs: { [nodeId]: output } };
}

async function todoListNode(state: MainStateType) {
    const result = await invokeModelWithFallback("fast", async (model) =>
        model
            .withStructuredOutput(TasksSchema)
            .invoke([
                new SystemMessage(
                    "Extract actionable tasks explicitly assigned or discussed in this meeting. Return task, optional owner, and optional due date. Do not invent an owner or date.",
                ),
                new HumanMessage(state.transcript.text),
            ]),
    );
    const db = await getMongoDb();
    const tasks = await Promise.all(
        result.tasks.map(async (task) => {
            const taskId = `${state.conversationId}:${task.task.toLowerCase().replace(/\s+/gu, "-")}`;
            await db.collection("tasks").updateOne(
                { userId: state.userId, taskId },
                {
                    $setOnInsert: {
                        userId: state.userId,
                        conversationId: state.conversationId,
                        runId: state.runId,
                        taskId,
                        ...task,
                        completed: false,
                        status: "open",
                        createdAt: new Date(),
                    },
                },
                { upsert: true },
            );
            return { taskId, ...task };
        }),
    );
    const markdown = tasks.length
        ? tasks
              .map(
                  (task) =>
                      `- ${task.task}${task.owner ? ` — ${task.owner}` : ""}${task.due ? ` (due ${task.due})` : ""}`,
              )
              .join("\n")
        : "Not mentioned";
    const output = await persistStructuredOutput(
        state,
        "toDoListGenAgent",
        "Follow-up tasks",
        markdown,
        { tasks },
    );
    return { tasks, agentOutputs: { toDoListGenAgent: output } };
}

async function contextNode(
    state: MainStateType,
    category: "classroom" | "workMeeting",
    nodeId: "classroomContextNode" | "workMeetingContextNode",
) {
    const hits = await searchAppContext(
        state.userId,
        state.transcript.text.slice(0, 1000),
        5,
        category,
    );
    const context: AgentOutput[] = hits.map((hit) =>
        AgentOutputSchema.parse({
            nodeId: String(hit.sourceNode),
            title: String(hit.title),
            markdown: String(hit.markdown),
            structured: { contextId: hit.id },
            language: String(hit.language),
            flags: [],
            sources: [],
            attempt: 1,
        }),
    );
    const output = await persistStructuredOutput(
        state,
        nodeId,
        `${category} context retrieval`,
        `${context.length} prior context entries retrieved.`,
        { contextIds: context.map((item) => item.structured) },
    );
    return { retrievedContext: context, agentOutputs: { [nodeId]: output } };
}

async function managerNode(
    state: MainStateType,
    category: ConversationCategory,
    nodeId: NodeName,
    group: NodeName[],
) {
    const relevant = group.flatMap((node) =>
        state.agentOutputs[node]
            ? [
                  {
                      nodeId: node,
                      title: state.agentOutputs[node].title,
                      markdown: state.agentOutputs[node].markdown,
                      structured: state.agentOutputs[node].structured,
                  },
              ]
            : [],
    );
    const verdict = await invokeModelWithFallback("smart", async (model) =>
        model.withStructuredOutput(ManagerVerdictSchema).invoke([
            new SystemMessage(
                "Review the agent outputs against the transcript. Check required content, transcript fidelity, output language, missing information marked Not mentioned, and structured validity. Never approve invented facts. If any required input is missing, ask for redo.",
            ),
            new HumanMessage(
                JSON.stringify({
                    transcript: state.transcript.text,
                    outputLanguage: state.outputLanguage,
                    outputs: relevant,
                    maxRetries: getEnv().MANAGER_MAX_RETRIES,
                }),
            ),
        ]),
    );
    const currentRetries = state.retryCount[category] ?? 0;
    const exhausted =
        !verdict.satisfactory && currentRetries >= getEnv().MANAGER_MAX_RETRIES;
    const accepted = verdict.satisfactory || exhausted;
    const output = await persistStructuredOutput(
        state,
        nodeId,
        `${category} quality review`,
        verdict.satisfactory
            ? "Manager approved outputs."
            : exhausted
              ? "Retry limit reached; review is required."
              : "Manager requested a redo.",
        verdict,
        exhausted
            ? [
                  {
                      type: "needs_review",
                      text: "Manager retry limit reached",
                      reason: verdict.redoInstructions,
                  },
              ]
            : [],
    );
    return {
        managerVerdicts: { [category]: accepted },
        managerFeedback: { [category]: verdict.redoInstructions },
        retryCount: {
            [category]: verdict.satisfactory
                ? currentRetries
                : exhausted
                  ? currentRetries
                  : currentRetries + 1,
        },
        agentOutputs: { [nodeId]: output },
        status: exhausted ? ("needs_review" as const) : state.status,
    };
}

async function mergerNode(
    state: MainStateType,
    category: ConversationCategory,
    nodeId: NodeName,
    included: NodeName[],
) {
    const outputs = included.flatMap((key) =>
        state.agentOutputs[key] ? [state.agentOutputs[key]] : [],
    );
    const markdown = outputs
        .map((item) => `## ${item.title}\n\n${item.markdown}`)
        .join("\n\n");
    const summary = await invokeModelWithFallback("fast", async (model) =>
        model
            .withStructuredOutput(MarkdownSchema)
            .invoke([
                new SystemMessage(
                    "Write a short factual contextSummary and title for these notes. Use only the provided assembled markdown. Return the same output language and do not add facts.",
                ),
                new HumanMessage(
                    JSON.stringify({ outputLanguage: state.outputLanguage, markdown }),
                ),
            ]),
    );
    const merged = `# ${summary.title}\n\n${markdown}`;
    const output = await persistStructuredOutput(state, nodeId, summary.title, merged, {
        contextSummary: summary.contextSummary,
        includedNodes: included,
    });
    const mergedMarkdown = { [category]: merged };
    await addToAppContext({
        userId: state.userId,
        conversationId: state.conversationId,
        category,
        sourceNode: nodeId,
        kind: "generated_output",
        title: summary.title,
        markdown: merged,
        contextSummary: summary.contextSummary,
        language: state.outputLanguage,
        createdAt: new Date().toISOString(),
    });
    return {
        mergedMarkdown,
        finalMarkdown: merged,
        agentOutputs: { [nodeId]: output },
        status:
            state.status === "needs_review"
                ? ("needs_review" as const)
                : ("completed" as const),
    };
}

async function classroomSynthesisNode(state: MainStateType) {
    const included: NodeName[] = [
        "classroomManagerAgent",
        "mindmapGenAgent",
        "flashcardGenAgent",
        "flowchartGenAgent",
        "graphGenAgent",
        "videoResourceResearchAgent",
        "textResourceResearchAgent",
        "classroomReminderSetterAgent",
    ];
    const outputs = included.flatMap((node) =>
        state.agentOutputs[node] ? [state.agentOutputs[node]] : [],
    );
    const result = await invokeModelWithFallback("smart", async (model) =>
        model
            .withStructuredOutput(z.object({ title: z.string(), markdown: z.string() }))
            .invoke([
                new SystemMessage(
                    "Synthesize the approved classroom notes, infographic outputs, resource research, and reminder results into one final classroom markdown. Keep facts sourced to transcript or retrieved context; retain headings and note omissions.",
                ),
                new HumanMessage(
                    JSON.stringify({
                        outputLanguage: state.outputLanguage,
                        transcript: state.transcript.text,
                        outputs,
                    }),
                ),
            ]),
    );
    const output = await persistStructuredOutput(
        state,
        "summarySynthesizerAgent",
        result.title,
        result.markdown,
        { includedNodes: included },
    );
    await addToAppContext({
        userId: state.userId,
        conversationId: state.conversationId,
        category: "classroom",
        sourceNode: "summarySynthesizerAgent",
        kind: "summary_synthesis",
        title: result.title,
        markdown: result.markdown,
        contextSummary: result.markdown.slice(0, 500),
        language: state.outputLanguage,
        createdAt: new Date().toISOString(),
    });
    return { agentOutputs: { summarySynthesizerAgent: output } };
}

function categoryForState(state: MainStateType): ConversationCategory {
    return state.category ?? "classroom";
}
function managerBranch(
    state: MainStateType,
    category: ConversationCategory,
    retryTarget: NodeName,
    mergeTarget: string,
): string {
    if (!state.managerVerdicts[category]) return retryTarget;
    return mergeTarget;
}
function completeRun(state: MainStateType): MainStateType["status"] {
    return state.status === "needs_review" ? "needs_review" : "completed";
}

export async function createMainGraph(options: { checkpointer?: MongoDBSaver } = {}) {
    const builder = new StateGraph(MainState) as unknown as StateGraph<
        typeof MainState,
        MainStateType,
        Partial<MainStateType>,
        string
    >;
    for (const nodeName of nodeNames) {
        if (nodeName === "listenerNode") builder.addNode(nodeName, listenerNode);
        else if (nodeName === "classifierNode") builder.addNode(nodeName, classifierNode);
        else if (nodeName === "classroomContextNode")
            builder.addNode(nodeName, (state) =>
                contextNode(state, "classroom", nodeName),
            );
        else if (nodeName === "workMeetingContextNode")
            builder.addNode(nodeName, (state) =>
                contextNode(state, "workMeeting", nodeName),
            );
        else if (nodeName === "dayToDayClassifierAgent")
            builder.addNode(nodeName, dayClassifierNode);
        else if (nodeName === "classroomImportantDatesCollectorAgent")
            builder.addNode(nodeName, (state) => importantDatesNode(state, nodeName));
        else if (nodeName === "workMeetingImportantDatesCollectorAgent")
            builder.addNode(nodeName, (state) => importantDatesNode(state, nodeName));
        else if (nodeName === "classroomReminderSetterAgent")
            builder.addNode(nodeName, (state) =>
                reminderSetterNode(
                    state,
                    nodeName,
                    "classroomImportantDatesCollectorAgent",
                ),
            );
        else if (nodeName === "workMeetingReminderSetterAgent")
            builder.addNode(nodeName, (state) =>
                reminderSetterNode(
                    state,
                    nodeName,
                    "workMeetingImportantDatesCollectorAgent",
                ),
            );
        else if (nodeName === "toDoListGenAgent") builder.addNode(nodeName, todoListNode);
        else if (nodeName === "classroomManagerAgent")
            builder.addNode(nodeName, (state) =>
                managerNode(state, "classroom", nodeName, [
                    "classOverviewGenAgent",
                    "lectureSummaryGenAgent",
                    "relatedFormulaDerivationProviderAgent",
                    "importantConceptsExplainerAgent",
                ]),
            );
        else if (nodeName === "workMeetingManagerAgent")
            builder.addNode(nodeName, (state) =>
                managerNode(state, "workMeeting", nodeName, ["meetingSummarizerAgent"]),
            );
        else if (nodeName === "brainstormingManagerAgent")
            builder.addNode(nodeName, (state) =>
                managerNode(state, "brainstorming", nodeName, ["summaryGenAgent"]),
            );
        else if (nodeName === "dayToDayManagerAgent")
            builder.addNode(nodeName, (state) =>
                managerNode(state, "dayToDay", nodeName, ["summarizerAgent"]),
            );
        else if (nodeName === "classroomMdMergerContextGenAgent")
            builder.addNode(nodeName, (state) =>
                mergerNode(state, "classroom", nodeName, ["summarySynthesizerAgent"]),
            );
        else if (nodeName === "workMeetingMdMergerContextGenAgent")
            builder.addNode(nodeName, (state) =>
                mergerNode(state, "workMeeting", nodeName, [
                    "meetingSummarizerAgent",
                    "workMeetingManagerAgent",
                    "toDoListGenAgent",
                    "workMeetingTechResearcherAgent",
                    "workMeetingImportantDatesCollectorAgent",
                    "workMeetingReminderSetterAgent",
                ]),
            );
        else if (nodeName === "brainstormingMdMergerContextGenAgent")
            builder.addNode(nodeName, (state) =>
                mergerNode(state, "brainstorming", nodeName, [
                    "summaryGenAgent",
                    "brainstormingTechResearcherAgent",
                    "similarProductsResearcherAgent",
                    "suggestionAgent",
                    "brainstormingManagerAgent",
                ]),
            );
        else if (nodeName === "dayToDayMdMergerContextGenAgent")
            builder.addNode(nodeName, (state) =>
                mergerNode(state, "dayToDay", nodeName, [
                    "summarizerAgent",
                    "dayToDayManagerAgent",
                    "noteTakerAgent",
                    "medicineResearchAgent",
                    "listMakerAgent",
                ]),
            );
        else if (nodeName === "summarySynthesizerAgent")
            builder.addNode(nodeName, classroomSynthesisNode);
        else if (
            [
                "videoResourceResearchAgent",
                "textResourceResearchAgent",
                "workMeetingTechResearcherAgent",
                "brainstormingTechResearcherAgent",
                "similarProductsResearcherAgent",
                "medicineResearchAgent",
            ].includes(nodeName)
        ) {
            builder.addNode(nodeName, (state) =>
                executeResearchNode(
                    nodeName,
                    agentDescriptions[nodeName],
                    state,
                    nodeName === "videoResourceResearchAgent" ? ["youtube.com"] : [],
                ),
            );
        } else builder.addNode(nodeName, agentNodeRegistry[nodeName]);
    }
    builder.addNode("classroomManagerApproved", () => ({}));
    builder.addNode("workMeetingManagerApproved", () => ({}));
    builder.addNode("brainstormingManagerApproved", () => ({}));

    builder.addEdge(START, "listenerNode");
    builder.addConditionalEdges(
        "listenerNode",
        (state) => (state.status === "insufficient_transcript" ? END : "classifierNode"),
        { classifierNode: "classifierNode", [END]: END },
    );
    builder.addConditionalEdges(
        "classifierNode",
        (state) => state.category ?? "classroom",
        {
            classroom: "classroomContextNode",
            workMeeting: "workMeetingContextNode",
            brainstorming: "brainstormingAgent",
            dayToDay: "dayToDayClassifierAgent",
        },
    );

    builder.addEdge("classroomContextNode", "classroomAgent");
    builder.addEdge("classroomAgent", "notesGenAgent");
    builder.addEdge("classroomAgent", "infographicGeneratorAgent");
    builder.addEdge("classroomAgent", "resourceGathererAgent");
    builder.addEdge("classroomAgent", "classroomImportantDatesCollectorAgent");
    builder.addEdge("notesGenAgent", "classOverviewGenAgent");
    builder.addEdge("notesGenAgent", "lectureSummaryGenAgent");
    builder.addEdge("notesGenAgent", "relatedFormulaDerivationProviderAgent");
    builder.addEdge("notesGenAgent", "importantConceptsExplainerAgent");
    builder.addEdge(
        [
            "classOverviewGenAgent",
            "lectureSummaryGenAgent",
            "relatedFormulaDerivationProviderAgent",
            "importantConceptsExplainerAgent",
        ],
        "classroomManagerAgent",
    );
    builder.addConditionalEdges(
        "classroomManagerAgent",
        (state) =>
            managerBranch(
                state,
                "classroom",
                "notesGenAgent",
                "classroomManagerApproved",
            ) as NodeName,
        {
            notesGenAgent: "notesGenAgent",
            classroomManagerApproved: "classroomManagerApproved" as never,
        },
    );
    builder.addEdge("infographicGeneratorAgent", "mindmapGenAgent");
    builder.addEdge("infographicGeneratorAgent", "flashcardGenAgent");
    builder.addEdge("infographicGeneratorAgent", "flowchartGenAgent");
    builder.addEdge("infographicGeneratorAgent", "graphGenAgent");
    for (const node of [
        "mindmapGenAgent",
        "flashcardGenAgent",
        "flowchartGenAgent",
        "graphGenAgent",
        "resourceGathererAgent",
        "videoResourceResearchAgent",
        "textResourceResearchAgent",
        "classroomImportantDatesCollectorAgent",
        "classroomReminderSetterAgent",
    ] as const) {
        if (node === "resourceGathererAgent") {
            builder.addEdge(node, "videoResourceResearchAgent");
            builder.addEdge(node, "textResourceResearchAgent");
        } else if (node === "classroomImportantDatesCollectorAgent")
            builder.addEdge(node, "classroomReminderSetterAgent");
        else if (
            node !== "videoResourceResearchAgent" &&
            node !== "textResourceResearchAgent" &&
            node !== "classroomReminderSetterAgent"
        )
            continue;
    }
    builder.addEdge(
        [
            "classroomManagerApproved",
            "mindmapGenAgent",
            "flashcardGenAgent",
            "flowchartGenAgent",
            "graphGenAgent",
            "videoResourceResearchAgent",
            "textResourceResearchAgent",
            "classroomReminderSetterAgent",
        ],
        "summarySynthesizerAgent",
    );
    builder.addEdge("summarySynthesizerAgent", "classroomMdMergerContextGenAgent");
    builder.addEdge("classroomMdMergerContextGenAgent", END);

    builder.addEdge("workMeetingContextNode", "workMeetingAgent");
    builder.addEdge("workMeetingAgent", "meetingSummarizerAgent");
    builder.addEdge("workMeetingAgent", "toDoListGenAgent");
    builder.addEdge("workMeetingAgent", "workMeetingImportantDatesCollectorAgent");
    builder.addEdge("toDoListGenAgent", "workMeetingTechResearcherAgent");
    builder.addEdge(
        "workMeetingImportantDatesCollectorAgent",
        "workMeetingReminderSetterAgent",
    );
    builder.addEdge("meetingSummarizerAgent", "workMeetingManagerAgent");
    builder.addConditionalEdges(
        "workMeetingManagerAgent",
        (state) =>
            managerBranch(
                state,
                "workMeeting",
                "meetingSummarizerAgent",
                "workMeetingManagerApproved",
            ) as NodeName,
        {
            meetingSummarizerAgent: "meetingSummarizerAgent",
            workMeetingManagerApproved: "workMeetingManagerApproved" as never,
        },
    );
    builder.addEdge(
        [
            "workMeetingManagerApproved",
            "workMeetingTechResearcherAgent",
            "workMeetingReminderSetterAgent",
        ],
        "workMeetingMdMergerContextGenAgent",
    );
    builder.addEdge("workMeetingMdMergerContextGenAgent", END);

    builder.addEdge("brainstormingAgent", "summaryGenAgent");
    builder.addEdge("brainstormingAgent", "brainstormingTechResearcherAgent");
    builder.addEdge("brainstormingAgent", "similarProductsResearcherAgent");
    builder.addEdge("similarProductsResearcherAgent", "suggestionAgent");
    builder.addEdge("summaryGenAgent", "brainstormingManagerAgent");
    builder.addConditionalEdges(
        "brainstormingManagerAgent",
        (state) =>
            managerBranch(
                state,
                "brainstorming",
                "summaryGenAgent",
                "brainstormingManagerApproved",
            ) as NodeName,
        {
            summaryGenAgent: "summaryGenAgent",
            brainstormingManagerApproved: "brainstormingManagerApproved" as never,
        },
    );
    builder.addEdge(
        [
            "brainstormingManagerApproved",
            "brainstormingTechResearcherAgent",
            "suggestionAgent",
        ],
        "brainstormingMdMergerContextGenAgent",
    );
    builder.addEdge("brainstormingMdMergerContextGenAgent", END);

    builder.addConditionalEdges(
        "dayToDayClassifierAgent",
        (state) => state.subCategory ?? "doctorsAppointment",
        {
            doctorsAppointment: "summarizerAgent",
            medicalShop: "noteTakerAgent",
            economic: "listMakerAgent",
        },
    );
    builder.addEdge("summarizerAgent", "dayToDayManagerAgent");
    builder.addConditionalEdges(
        "dayToDayManagerAgent",
        (state) =>
            managerBranch(
                state,
                "dayToDay",
                "summarizerAgent",
                "dayToDayMdMergerContextGenAgent",
            ),
        {
            summarizerAgent: "summarizerAgent",
            dayToDayMdMergerContextGenAgent: "dayToDayMdMergerContextGenAgent",
        },
    );
    builder.addEdge("noteTakerAgent", "medicineResearchAgent");
    builder.addEdge("medicineResearchAgent", "dayToDayMdMergerContextGenAgent");
    builder.addEdge("listMakerAgent", "dayToDayMdMergerContextGenAgent");
    builder.addEdge("dayToDayMdMergerContextGenAgent", END);

    return builder.compile(options);
}

export function getMainGraph() {
    return createMainGraph();
}
export function getCategoryRouting(
    state: Pick<MainStateType, "category">,
): ConversationCategory {
    return categoryForState(state as MainStateType);
}
export function getFinalStatus(state: MainStateType) {
    return completeRun(state);
}
