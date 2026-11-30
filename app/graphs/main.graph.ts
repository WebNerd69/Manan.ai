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
import { dayToDayManagerPrompt } from "@/agents/dayToDay/dayToDayManager/dayToDayManager.prompt";
import { ThingsToRememberSchema } from "@/agents/dayToDay/thingsToRemember/thingsToRemember.schema";
import { MedicineResearchSchema } from "@/agents/dayToDay/medicineResearch/medicineResearch.schema";
import { DayToDaySummarySchema } from "@/agents/dayToDay/dayToDaySummaryGen/dayToDaySummaryGen.schema";
import { SimilarProductsStructuredSchema } from "@/agents/brainstorming/similarProductsResearcher/similarProductsResearcher.schema";
import { BrainstormingTechStructuredSchema } from "@/agents/brainstorming/brainstormingTechResearcher/brainstormingTechResearcher.schema";
import { SummaryGenStructuredSchema } from "@/agents/brainstorming/summaryGen/summaryGen.schema";
import { SuggestionStructuredSchema } from "@/agents/brainstorming/suggestion/suggestion.schema";
import { brainstormingManagerPrompt } from "@/agents/brainstorming/brainstormingManager/brainstormingManager.prompt";
import { withCompactClassroomResearchContext } from "@/agents/classroom/classroomResearchQuery";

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

export function brainstormingResearchIssues(state: MainStateType): Array<{ nodeId: NodeName; problem: string }> {
    const issues: Array<{ nodeId: NodeName; problem: string }> = [];
    const products = SimilarProductsStructuredSchema.safeParse(state.agentOutputs.similarProductsResearcherAgent?.structured);
    const tech = BrainstormingTechStructuredSchema.safeParse(state.agentOutputs.brainstormingTechResearcherAgent?.structured);
    const summary = SummaryGenStructuredSchema.safeParse(state.agentOutputs.summaryGenAgent?.structured);
    const suggestions = SuggestionStructuredSchema.safeParse(state.agentOutputs.suggestionAgent?.structured);
    for (const nodeId of ["summaryGenAgent", "brainstormingTechResearcherAgent", "similarProductsResearcherAgent", "suggestionAgent"] as const) if (!state.agentOutputs[nodeId]) issues.push({ nodeId, problem: "Required brainstorming branch output is missing." });
    if (!products.success) issues.push({ nodeId: "similarProductsResearcherAgent", problem: "Similar-products structured research is missing or invalid." });
    else {
        const data = products.data;
        if (new Set(data.researchTrace.queries.map((query) => query.q.toLocaleLowerCase())).size < 3 || data.researchTrace.urlsExtracted.length < 3) issues.push({ nodeId: "similarProductsResearcherAgent", problem: "Run at least three distinct searches and extract at least three source pages." });
        if (data.products.length < 3 && !data.flags.includes("limited_results")) issues.push({ nodeId: "similarProductsResearcherAgent", problem: "Find at least three products or set limited_results after widening the search." });
        const productIssues = data.products.filter((product) => product.sources.length < 2 || product.sources.some((source) => !data.researchTrace.urlsVerified.includes(source.url)) || [...product.pros, ...product.cons, product.overview, ...product.keyFeatures, ...product.targetUsers].some((claim) => !claim.sourceUrls.length || claim.sourceUrls.some((url) => !product.sources.some((source) => source.url === url))) || (product.pricing.text && (!product.pricing.sourceUrls.length || product.pricing.sourceUrls.some((url) => !product.sources.some((source) => source.url === url)))));
        if (productIssues.length) issues.push({ nodeId: "similarProductsResearcherAgent", problem: `Every listed product and every pro/con/price claim needs verified source evidence; check ${productIssues.map((product) => product.name).join(", ")}.` });
        if (data.marketGaps.some((gap) => !gap.sourceUrls.length || gap.sourceUrls.some((url) => !data.researchTrace.urlsVerified.includes(url)))) issues.push({ nodeId: "similarProductsResearcherAgent", problem: "Every market gap needs a verified source URL." });
        if (data.products.some((product) => product.confidence === "high" && product.sources.filter((source) => source.kind === "independent").length < 2)) issues.push({ nodeId: "similarProductsResearcherAgent", problem: "High confidence requires at least two independent sources for that product." });
        if (data.comparison.products.some((row) => Object.keys(row.values).length && (!row.sourceUrls.length || row.sourceUrls.some((url) => !data.researchTrace.urlsVerified.includes(url))))) issues.push({ nodeId: "similarProductsResearcherAgent", problem: "Every comparison row with factual values needs verified source URLs." });
    }
    if (!tech.success) issues.push({ nodeId: "brainstormingTechResearcherAgent", problem: "Technology research structure is missing or invalid." });
    else {
        const data = tech.data;
        if (new Set(data.researchTrace.queries.map((query) => query.q.toLocaleLowerCase())).size < 3 || data.researchTrace.urlsExtracted.length < 3) issues.push({ nodeId: "brainstormingTechResearcherAgent", problem: "Run at least three diverse searches and extract at least three technology pages." });
        if (!data.areas.some((area) => /module|librar/iu.test(area.name)) || !data.areas.some((area) => /hardware/iu.test(area.name)) || !data.areas.some((area) => /app|service/iu.test(area.name))) issues.push({ nodeId: "brainstormingTechResearcherAgent", problem: "Cover modules and libraries, hardware, and apps and services." });
        if (!data.areas.some((area) => area.options.some((option) => !option.mentionedInConversation))) issues.push({ nodeId: "brainstormingTechResearcherAgent", problem: "Include researched technology options that the speakers did not mention." });
        if (data.areas.some((area) => area.options.length < 3) && !data.flags.includes("limited_results")) issues.push({ nodeId: "brainstormingTechResearcherAgent", problem: "Provide at least three options per capability area or flag limited_results." });
        const unsupported = data.areas.flatMap((area) => area.options).filter((option) => !data.researchTrace.urlsVerified.includes(option.documentationUrl) || !(/(^|\.)(?:docs|developer|developers)\.|github\.com|\/(?:docs?|api|reference|documentation|quickstart|sdk)(?:\/|$)/iu.test(option.documentationUrl) || /documentation|\bdocs?\b|api reference|developer guide|usage guide|manual|datasheet|specifications/iu.test(option.documentationTitle)) || /\/(?:blog|news|press|compare|reviews?)\b/iu.test(new URL(option.documentationUrl).pathname) || [...option.whatItDoes.sourceUrls, ...option.whyItFits.sourceUrls, ...option.pros.flatMap((claim) => claim.sourceUrls), ...option.cons.flatMap((claim) => claim.sourceUrls), ...(option.maturity?.sourceUrls ?? []), ...(option.licenseOrPricing?.sourceUrls ?? [])].some((url) => !data.researchTrace.urlsVerified.includes(url)));
        const unsourcedTechClaims = [...data.mentionedAssessment.map((item) => item.assessment), ...data.starterStack.map((item) => item.reason)].filter((claim) => !claim.sourceUrls.length || claim.sourceUrls.some((url) => !data.researchTrace.urlsVerified.includes(url)));
        if (unsupported.length || unsourcedTechClaims.length) issues.push({ nodeId: "brainstormingTechResearcherAgent", problem: `Technology claims need verified documentation and source links${unsupported.length ? ` for ${unsupported.map((option) => option.name).join(", ")}` : " in the mentioned-technology assessment or starter stack"}.` });
    }
    if (!summary.success) issues.push({ nodeId: "summaryGenAgent", problem: "Summary schema is missing or invalid." });
    else {
        const transcriptOnlyFacts = [summary.data.coreIdea, summary.data.personalisedSummary, ...summary.data.ideasDiscussed, ...summary.data.decisionsMade, ...summary.data.problemsAndChallenges, ...summary.data.technologiesMentioned, ...summary.data.questionsAndUnresolvedThoughts, ...summary.data.alternateApproachesDiscussed];
        if (transcriptOnlyFacts.some((fact) => fact.text !== "Not mentioned" && (!fact.sourceQuote || !state.transcript.text.includes(fact.sourceQuote)))) issues.push({ nodeId: "summaryGenAgent", problem: "Transcript-only summary sections must have exact supporting transcript quotes." });
        if (summary.data.alternateApproachesSuggested.length < 3 || summary.data.alternateApproachesSuggested.length > 5 || summary.data.alternateApproachesSuggested.some((item) => item.origin !== "suggested" || item.ungrounded !== (item.sourceUrls.length === 0) || item.sourceUrls.some((url) => !summary.data.researchTrace.urlsVerified.includes(url)))) issues.push({ nodeId: "summaryGenAgent", problem: "Include 3–5 AI-suggested alternate approaches with correct labels and verified sources for grounded ideas." });
        if (summary.data.researchTrace.queries.length > 3) issues.push({ nodeId: "summaryGenAgent", problem: "Alternate-approach research exceeded the three-search budget." });
    }
    if (!suggestions.success) issues.push({ nodeId: "suggestionAgent", problem: "Competitor-positioning suggestions are missing or invalid." });
    else if (suggestions.data.suggestions.length < 3 || suggestions.data.suggestions.some((item) => !item.productGaps.length || !item.sourceUrls.length || item.productGaps.some((gap) => {
        if (!products.success) return true;
        const product = products.data.products.find((candidate) => candidate.name.toLocaleLowerCase() === gap.productName.toLocaleLowerCase());
        if (!product) return true;
        const groundedInProduct = product.cons.some((claim) => claim.sourceUrls.some((url) => gap.sourceUrls.includes(url)));
        const groundedInLandscape = products.data.marketGaps.some((claim) => claim.sourceUrls.some((url) => gap.sourceUrls.includes(url)) && product.sources.some((source) => claim.sourceUrls.includes(source.url)));
        return !groundedInProduct && !groundedInLandscape;
    }))) issues.push({ nodeId: "suggestionAgent", problem: "Provide at least three positioning ideas tied to named product gaps and evidence." });
    return issues;
}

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
    "dayToDaySummaryGenAgent",
    "thingsToRememberAgent",
    "listMakerAgent",
    "dayToDayManagerAgent",
    "dayToDayMdMergerContextGenAgent",
];

export function getDayToDayBranchTargets(subCategory: MainStateType["subCategory"]): NodeName[] {
    switch (subCategory ?? "doctorsAppointment") {
        case "doctorsAppointment": return ["summarizerAgent", "noteTakerAgent", "dayToDaySummaryGenAgent"];
        case "medicalShop": return ["noteTakerAgent", "dayToDaySummaryGenAgent"];
        case "economic": return ["listMakerAgent", "thingsToRememberAgent", "dayToDaySummaryGenAgent"];
    }
}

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
    const result = state.subCategory ? { subCategory: state.subCategory, confidence: Number((state.agentOutputs.dayToDayClassifierAgent?.structured as { confidence?: number } | undefined)?.confidence ?? 1), rationale: "Retained the classified subcategory for manager redo." } : await invokeModelWithFallback("fast", async (model) =>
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
    const tasks = result.tasks.map(
        (task) => {
            const taskId = `${state.conversationId}:${task.task.toLowerCase().replace(/\s+/gu, "-")}`;
            return { taskId, ...task };
        },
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
                `Review the agent outputs against the transcript. Check required content, transcript fidelity, output language, missing information marked Not mentioned, and structured validity. Never approve invented facts. If any required input is missing, ask for redo.${category === "dayToDay" ? `\n\n${dayToDayManagerPrompt}` : category === "brainstorming" ? `\n\n${brainstormingManagerPrompt}` : ""}`,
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
    const safetyIssues: Array<{ nodeId: string; problem: string }> = [];
    if (category === "dayToDay") {
        for (const node of group) if (!state.agentOutputs[node]) safetyIssues.push({ nodeId: node, problem: "Required subcategory output is missing." });
        if (!DayToDaySummarySchema.safeParse(state.agentOutputs.dayToDaySummaryGenAgent?.structured).success) safetyIssues.push({ nodeId: "dayToDaySummaryGenAgent", problem: "Narrative summary structure is invalid." });
        const things = ThingsToRememberSchema.safeParse(state.agentOutputs.thingsToRememberAgent?.structured);
        if (!things.success) safetyIssues.push({ nodeId: "thingsToRememberAgent", problem: "Things-to-remember structure is invalid." });
        if (state.subCategory === "doctorsAppointment" || state.subCategory === "medicalShop") {
            const medicineInfo = MedicineResearchSchema.safeParse(state.agentOutputs.medicineResearchAgent?.structured);
            const noteTaker = z.object({ medicines: z.array(z.object({ nameAsHeard: z.string() })) }).safeParse(state.agentOutputs.noteTakerAgent?.structured);
            if (!medicineInfo.success) safetyIssues.push({ nodeId: "medicineResearchAgent", problem: "Sourced medicine information is missing or invalid." });
            if (!noteTaker.success) safetyIssues.push({ nodeId: "noteTakerAgent", problem: "Medicine list is missing." });
            if (medicineInfo.success && noteTaker.success) {
                for (const noted of noteTaker.data.medicines) {
                    const researched = medicineInfo.data.medicines.find((medicine) => medicine.nameAsHeard.toLocaleLowerCase() === noted.nameAsHeard.toLocaleLowerCase());
                    if (!researched) safetyIssues.push({ nodeId: "medicineResearchAgent", problem: `Medicine ${noted.nameAsHeard} has no research entry.` });
                    else if (researched.verified && !researched.sources.length) safetyIssues.push({ nodeId: "medicineResearchAgent", problem: `Verified medicine ${noted.nameAsHeard} has no source links.` });
                    else if (!researched.verified && !researched.flags.length) safetyIssues.push({ nodeId: "medicineResearchAgent", problem: `Unresolved medicine ${noted.nameAsHeard} is missing a verify flag.` });
                    if (things.success) {
                        const remembered = things.data.medicines.find((medicine) => medicine.nameAsHeard.toLocaleLowerCase() === noted.nameAsHeard.toLocaleLowerCase());
                        if (!remembered) safetyIssues.push({ nodeId: "thingsToRememberAgent", problem: `Things to remember is missing ${noted.nameAsHeard}.` });
                    }
                }
            }
            if (things.success) {
                if (things.data.variant !== "medical") safetyIssues.push({ nodeId: "thingsToRememberAgent", problem: "Medical subcategory must use the medical variant." });
                if (things.data.disclaimer !== "Confirm with your doctor or pharmacist.") safetyIssues.push({ nodeId: "thingsToRememberAgent", problem: "Required clinician disclaimer is missing." });
                if (!things.data.highlighted && (things.data.fromConversation.length > 0 || things.data.medicines.length > 0)) safetyIssues.push({ nodeId: "thingsToRememberAgent", problem: "Medical output with instructions or medicines must be highlighted." });
                for (const medicine of things.data.medicines) {
                    const hasClaims = [medicine.commonSideEffects, medicine.seriousSideEffects, medicine.whatMayHappenAfterUse, medicine.precautions, medicine.whenToContactDoctor].some((values) => values.length > 0);
                    if (medicine.verified && (!medicine.sources.length || !medicine.commonSideEffects.length && !medicine.seriousSideEffects.length)) safetyIssues.push({ nodeId: "thingsToRememberAgent", problem: `Verified medicine ${medicine.nameAsHeard} requires sourced side effects and at least one source.` });
                    if (!medicine.verified && hasClaims) safetyIssues.push({ nodeId: "thingsToRememberAgent", problem: `Unverified medicine ${medicine.nameAsHeard} has side-effect claims.` });
                    if (hasClaims && !medicine.sources.length) safetyIssues.push({ nodeId: "thingsToRememberAgent", problem: `Medicine ${medicine.nameAsHeard} has a claim without a source.` });
                }
                if (/\b(?:start|stop|skip|change|increase|decrease)\s+(?:taking\s+)?(?:your\s+|the\s+)?(?:medicine|medication|dose|tablet|drug)\b/iu.test(state.agentOutputs.thingsToRememberAgent?.markdown ?? "")) safetyIssues.push({ nodeId: "thingsToRememberAgent", problem: "Output instructs the user to alter medicine or dose." });
            }
        } else if (things.success) {
            if (things.data.variant !== "general") safetyIssues.push({ nodeId: "thingsToRememberAgent", problem: "Economic subcategory must use the general variant." });
            if (things.data.highlighted) safetyIssues.push({ nodeId: "thingsToRememberAgent", problem: "Economic things-to-remember output must not be highlighted." });
        }
    } else if (category === "brainstorming") {
        safetyIssues.push(...brainstormingResearchIssues(state));
    }
    const finalVerdict = safetyIssues.length ? { satisfactory: false, issues: [...verdict.issues, ...safetyIssues], redoInstructions: [verdict.redoInstructions, ...safetyIssues.map((issue) => `${issue.nodeId}: ${issue.problem}`)].filter(Boolean).join("\n") } : verdict;
    const currentRetries = state.retryCount[category] ?? 0;
    const exhausted =
        !finalVerdict.satisfactory && currentRetries >= getEnv().MANAGER_MAX_RETRIES;
    const accepted = finalVerdict.satisfactory || exhausted;
    const output = await persistStructuredOutput(
        state,
        nodeId,
        `${category} quality review`,
        finalVerdict.satisfactory
            ? "Manager approved outputs."
            : exhausted
              ? "Retry limit reached; review is required."
              : "Manager requested a redo.",
        finalVerdict,
        exhausted
            ? [
                  {
                      type: "needs_review",
                      text: "Manager retry limit reached",
                      reason: finalVerdict.redoInstructions,
                  },
              ]
            : [],
    );
    return {
        managerVerdicts: { [category]: accepted },
        managerFeedback: { [category]: finalVerdict.redoInstructions },
        retryCount: {
            [category]: finalVerdict.satisfactory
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
    const researchContext = category === "brainstorming" ? (() => {
        const productData = SimilarProductsStructuredSchema.safeParse(state.agentOutputs.similarProductsResearcherAgent?.structured);
        const techData = BrainstormingTechStructuredSchema.safeParse(state.agentOutputs.brainstormingTechResearcherAgent?.structured);
        const idea = productData.success ? productData.data.ideaProfile.coreIdea : "";
        const competitors = productData.success ? productData.data.products.slice(0, 6).map((product) => product.name) : [];
        const stack = techData.success ? techData.data.starterStack.map((item) => `${item.area}: ${item.option}`) : [];
        return [idea ? `Idea: ${idea}.` : "", competitors.length ? `Main competitors: ${competitors.join(", ")}.` : "", stack.length ? `Recommended starter stack: ${stack.join("; ")}.` : ""].filter(Boolean).join(" ");
    })() : "";
    const contextSummary = [summary.contextSummary, researchContext].filter(Boolean).join(" ");
    const output = await persistStructuredOutput(state, nodeId, summary.title, merged, {
        contextSummary,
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
        contextSummary,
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

const dayToDayManagerGroup = (state: MainStateType): NodeName[] => {
    const shared: NodeName[] = ["dayToDaySummaryGenAgent", "thingsToRememberAgent"];
    if (state.subCategory === "doctorsAppointment") return ["summarizerAgent", "noteTakerAgent", "medicineResearchAgent", ...shared];
    if (state.subCategory === "medicalShop") return ["noteTakerAgent", "medicineResearchAgent", ...shared];
    return ["listMakerAgent", ...shared];
};

async function dayToDayMergerNode(state: MainStateType) {
    const included: NodeName[] = ["dayToDaySummaryGenAgent", "thingsToRememberAgent", "summarizerAgent", "noteTakerAgent", "medicineResearchAgent", "listMakerAgent"];
    const outputs = included.flatMap((node) => state.agentOutputs[node] ? [state.agentOutputs[node]] : []);
    const markdown = outputs.map((item) => `## ${item.title}\n\n${item.markdown}`).join("\n\n");
    const parsedRemember = ThingsToRememberSchema.safeParse(state.agentOutputs.thingsToRememberAgent?.structured);
    const medicineNames = parsedRemember.success ? parsedRemember.data.medicines.map((medicine) => medicine.resolvedName ? `${medicine.nameAsHeard} (${medicine.resolvedName})` : medicine.nameAsHeard) : [];
    const summary = await invokeModelWithFallback("fast", async (model) => model.withStructuredOutput(MarkdownSchema).invoke([
        new SystemMessage("Write a short factual contextSummary and title from the assembled notes. Use only these notes, do not add facts, and explicitly mention each medicine name supplied in medicineNames so App Context can answer medicine follow-up questions."),
        new HumanMessage(JSON.stringify({ outputLanguage: state.outputLanguage, markdown, medicineNames })),
    ]));
    const contextSummary = [summary.contextSummary, medicineNames.length ? `Medicines discussed: ${medicineNames.join(", ")}.` : ""].filter(Boolean).join(" ");
    const merged = `# ${summary.title}\n\n${markdown}`;
    const output = await persistStructuredOutput(state, "dayToDayMdMergerContextGenAgent", summary.title, merged, { contextSummary, includedNodes: included });
    await addToAppContext({ userId: state.userId, conversationId: state.conversationId, category: "dayToDay", sourceNode: "dayToDayMdMergerContextGenAgent", kind: "generated_output", title: summary.title, markdown: merged, contextSummary, language: state.outputLanguage, createdAt: new Date().toISOString() });
    return { mergedMarkdown: { dayToDay: merged }, finalMarkdown: merged, agentOutputs: { dayToDayMdMergerContextGenAgent: output }, status: state.status === "needs_review" ? "needs_review" as const : "completed" as const };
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
            builder.addNode(nodeName, (state: MainStateType) => managerNode(state, "brainstorming", nodeName, ["summaryGenAgent", "brainstormingTechResearcherAgent", "similarProductsResearcherAgent", "suggestionAgent"]), { defer: true });
        else if (nodeName === "dayToDayManagerAgent")
            builder.addNode(nodeName, (state: MainStateType) => managerNode(state, "dayToDay", nodeName, dayToDayManagerGroup(state)), { defer: true });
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
        else if (nodeName === "dayToDayMdMergerContextGenAgent") builder.addNode(nodeName, dayToDayMergerNode);
        else if (nodeName === "summarySynthesizerAgent")
            builder.addNode(nodeName, classroomSynthesisNode);
        else if (
            [
                "videoResourceResearchAgent",
                "textResourceResearchAgent",
                "workMeetingTechResearcherAgent",
                "medicineResearchAgent",
            ].includes(nodeName)
        ) {
            builder.addNode(nodeName, (state) =>
                executeResearchNode(
                    nodeName,
                    agentDescriptions[nodeName],
                    nodeName === "videoResourceResearchAgent" || nodeName === "textResourceResearchAgent"
                        ? withCompactClassroomResearchContext(state)
                        : state,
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

    builder.addConditionalEdges("dayToDayClassifierAgent", (state) => getDayToDayBranchTargets(state.subCategory));
    builder.addEdge("summarizerAgent", "dayToDayManagerAgent");
    builder.addEdge("dayToDaySummaryGenAgent", "dayToDayManagerAgent");
    builder.addEdge("thingsToRememberAgent", "dayToDayManagerAgent");
    builder.addConditionalEdges(
        "dayToDayManagerAgent",
        (state) =>
            managerBranch(
                state,
                "dayToDay",
                "dayToDayClassifierAgent",
                "dayToDayMdMergerContextGenAgent",
            ),
        {
            dayToDayClassifierAgent: "dayToDayClassifierAgent",
            dayToDayMdMergerContextGenAgent: "dayToDayMdMergerContextGenAgent",
        },
    );
    builder.addEdge("noteTakerAgent", "medicineResearchAgent");
    builder.addEdge("medicineResearchAgent", "thingsToRememberAgent");
    builder.addEdge("listMakerAgent", "dayToDayManagerAgent");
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
