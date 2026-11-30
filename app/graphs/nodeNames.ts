export const nodeNames = [
    "listenerNode",
    "classifierNode",
    "classroomContextNode",
    "workMeetingContextNode",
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
    "workMeetingAgent",
    "meetingSummarizerAgent",
    "toDoListGenAgent",
    "workMeetingTechResearcherAgent",
    "workMeetingImportantDatesCollectorAgent",
    "workMeetingReminderSetterAgent",
    "workMeetingManagerAgent",
    "workMeetingMdMergerContextGenAgent",
    "brainstormingAgent",
    "summaryGenAgent",
    "brainstormingTechResearcherAgent",
    "similarProductsResearcherAgent",
    "suggestionAgent",
    "brainstormingManagerAgent",
    "brainstormingMdMergerContextGenAgent",
    "dayToDayClassifierAgent",
    "summarizerAgent",
    "noteTakerAgent",
    "medicineResearchAgent",
    "dayToDaySummaryGenAgent",
    "thingsToRememberAgent",
    "listMakerAgent",
    "dayToDayManagerAgent",
    "dayToDayMdMergerContextGenAgent",
] as const;

export type NodeName = (typeof nodeNames)[number];
export const categories = [
    "classroom",
    "workMeeting",
    "brainstorming",
    "dayToDay",
] as const;
export type ConversationCategory = (typeof categories)[number];

export const agentDescriptions: Record<NodeName, string> = {
    listenerNode:
        "Measure transcript word count, confidence, language, low confidence spans and noise indicators. Keep transcript verbatim.",
    classifierNode:
        "Classify the transcript as classroom, workMeeting, brainstorming, or dayToDay and provide confidence.",
    classroomContextNode:
        "Retrieve prior classroom notes for this user and category only.",
    workMeetingContextNode:
        "Retrieve prior work meeting notes for this user and category only.",
    classroomAgent:
        "Prepare the transcript and retrieved classroom context for four parallel branches: notes, infographic, resources, and important dates.",
    notesGenAgent: "Coordinate the notes branch using transcript and classroom context.",
    classOverviewGenAgent:
        "Subject name; Lecture number and date; Topics covered; Main objective of the lecture; What I should know after studying it.",
    lectureSummaryGenAgent:
        "Explain everything taught in professor sequence. Per topic include What is it?, Why does it matter?, How does it work?, Example, and Key takeaway.",
    relatedFormulaDerivationProviderAgent:
        "All formulas taught; meaning of every variable; when to use each; step-by-step derivations if taught; one solved numerical example; conditions and assumptions.",
    importantConceptsExplainerAgent:
        "Important definitions; difficult concepts in simpler words; easily confused concepts compared side by side; rules, properties, principles; connections.",
    infographicGeneratorAgent:
        "Prepare transcript and context for the infographic branch.",
    mindmapGenAgent:
        "Return a nested mind map node tree as JSON plus a readable outline.",
    flashcardGenAgent:
        "Return quiz-style flashcards as an array of topic, question, and answer.",
    flowchartGenAgent:
        "Return flowchart nodes and edges only if the topic needs one; otherwise explain why skipped.",
    graphGenAgent:
        "Return a chart specification (equation or data, domain, axis labels) only if required; otherwise explain why skipped.",
    resourceGathererAgent:
        "Prepare topics for parallel video and text resource research.",
    videoResourceResearchAgent:
        "Research topic-wise useful videos with Tavily restricted to youtube.com; include titles and URLs.",
    textResourceResearchAgent:
        "Research useful textual resources per topic with title, URL, and why useful.",
    classroomImportantDatesCollectorAgent:
        "Extract important dates as title, dateISO, type, sourceQuote, ambiguous. Do not resolve unsupported dates.",
    classroomReminderSetterAgent:
        "Create calendar reminders for extracted dates using the idempotent reminder service.",
    classroomManagerAgent:
        "Review the notes branch for required sections, transcript fidelity, output language, missing-info handling, and structured validity. Return a verdict.",
    classroomMdMergerContextGenAgent:
        "Assemble the notes markdown in stable order and produce a short retrieval context summary.",
    summarySynthesizerAgent:
        "Combine notes markdown, infographic outputs, resource outputs, and reminder results into the final classroom markdown.",
    workMeetingAgent:
        "Prepare transcript and retrieved work meeting context for summary, tasks, and important dates branches.",
    meetingSummarizerAgent:
        "Meeting overview; Important decisions; Important details mentioned; Team updates; Follow-up actions; Things to remember; Personalized summary.",
    toDoListGenAgent:
        "Extract meeting tasks with optional owner and due date; persist tasks in MongoDB.",
    workMeetingTechResearcherAgent:
        "Read extracted tasks and research useful technologies, guides, and resources online.",
    workMeetingImportantDatesCollectorAgent:
        "Extract meeting deadlines and dates with title, dateISO, type, sourceQuote, ambiguous.",
    workMeetingReminderSetterAgent:
        "Create idempotent Google Calendar deadline reminders.",
    workMeetingManagerAgent:
        "Review all work meeting branch outputs for fidelity, completeness, language, missing information, and valid structures. Return a verdict.",
    workMeetingMdMergerContextGenAgent:
        "Assemble work meeting branches in stable heading order and produce a short context summary.",
    brainstormingAgent:
        "Prepare the transcript for summary, technology research, and similar product research.",
    summaryGenAgent:
        "Core idea and overview; Ideas discussed; Decisions made; Problems and challenges; Technologies; Questions; Personalised summary; Alternate approaches.",
    brainstormingTechResearcherAgent:
        "Research technologies, modules, libraries, hardware, and apps that fit the idea, with documentation links.",
    similarProductsResearcherAgent:
        "Research similar products, limitations, pros, and cons.",
    suggestionAgent:
        "Use similar product research to suggest how the idea can stand out.",
    brainstormingManagerAgent:
        "Review all brainstorming outputs for fidelity, completeness, language, missing information, and valid structures. Return a verdict.",
    brainstormingMdMergerContextGenAgent:
        "Assemble brainstorming branches in stable heading order and produce a short context summary.",
    dayToDayClassifierAgent:
        "Classify day-to-day transcript as doctorsAppointment, medicalShop, or economic.",
    summarizerAgent:
        "Summary of the entire conversation; prescribed tests; symptoms; reports; medicine timing.",
    noteTakerAgent: "Names of medicines; timing of the medicines; prescribed tests.",
    medicineResearchAgent:
        "Research mentioned medicines using reliable web results, describe what they are for, and end with 'Confirm with your doctor or pharmacist.'",
    dayToDaySummaryGenAgent:
        "Write a short, plain-language overview of what happened, what was decided or advised, and what happens next for any Day-to-Day subcategory.",
    thingsToRememberAgent:
        "For medical conversations, show transcript-grounded clinician instructions and allowlisted, sourced medicine safety information; for economic conversations, list transcript-grounded amounts, deadlines, commitments, and follow-ups.",
    listMakerAgent: "Extract a buying and selling item list from the transcript.",
    dayToDayManagerAgent:
        "Review day-to-day outputs for transcript fidelity, language, missing info, and valid structures. Return a verdict.",
    dayToDayMdMergerContextGenAgent:
        "Assemble day-to-day branches in stable heading order and produce a short context summary.",
};

export const fastTierNodes = new Set<NodeName>([
    "classifierNode",
    "dayToDayClassifierAgent",
    "classroomImportantDatesCollectorAgent",
    "workMeetingImportantDatesCollectorAgent",
    "noteTakerAgent",
    "listMakerAgent",
    "toDoListGenAgent",
    "classroomMdMergerContextGenAgent",
    "workMeetingMdMergerContextGenAgent",
    "brainstormingMdMergerContextGenAgent",
    "dayToDayMdMergerContextGenAgent",
]);

export function getCategoryForNode(node: NodeName): ConversationCategory | undefined {
    if (
        node.startsWith("classroom") ||
        node === "notesGenAgent" ||
        node === "classOverviewGenAgent" ||
        node === "lectureSummaryGenAgent" ||
        node === "relatedFormulaDerivationProviderAgent" ||
        node === "importantConceptsExplainerAgent" ||
        node === "infographicGeneratorAgent" ||
        node === "mindmapGenAgent" ||
        node === "flashcardGenAgent" ||
        node === "flowchartGenAgent" ||
        node === "graphGenAgent" ||
        node === "resourceGathererAgent" ||
        node === "videoResourceResearchAgent" ||
        node === "textResourceResearchAgent" ||
        node === "summarySynthesizerAgent"
    )
        return "classroom";
    if (
        node.startsWith("workMeeting") ||
        node === "meetingSummarizerAgent" ||
        node === "toDoListGenAgent"
    )
        return "workMeeting";
    if (
        node.startsWith("brainstorming") ||
        node === "summaryGenAgent" ||
        node === "similarProductsResearcherAgent" ||
        node === "suggestionAgent"
    )
        return "brainstorming";
    if (
        node === "dayToDayClassifierAgent" ||
        node === "summarizerAgent" ||
        node === "noteTakerAgent" ||
        node === "medicineResearchAgent" ||
        node === "dayToDaySummaryGenAgent" ||
        node === "thingsToRememberAgent" ||
        node === "listMakerAgent" ||
        node === "dayToDayManagerAgent" ||
        node === "dayToDayMdMergerContextGenAgent"
    )
        return "dayToDay";
    return undefined;
}
