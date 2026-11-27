import { Annotation, END, Send, StateGraph } from "@langchain/langgraph";
import { RedisSaver } from "@langchain/langgraph-checkpoint-redis";
import { z } from "zod";
import { getModel, researchWeb } from "@/lib/llm";
import { retrieveAppContext, addAppContext } from "@/lib/langcache";
import { Task, Reminder } from "@/lib/db";
import { google } from "googleapis";

const S = Annotation.Root({
  userId: Annotation<string>(), conversationId: Annotation<string>(), threadId: Annotation<string>(),
  transcript: Annotation<string>(), language: Annotation<string>(), category: Annotation<string>(), requestedCategory: Annotation<string>(),
  dayToDayType: Annotation<string>({ reducer: (_a, b) => b, default: () => "" }),
  confidence: Annotation<number>({ reducer: (_a, b) => b, default: () => 0 }),
  outputs: Annotation<Record<string, string>>({ reducer: (a, b) => ({ ...a, ...b }), default: () => ({}) }),
  context: Annotation<string>({ reducer: (_a, b) => b, default: () => "" }),
  managerFeedback: Annotation<string>({ reducer: (_a, b) => b, default: () => "" }),
  managerSatisfactory: Annotation<boolean>({ reducer: (_a, b) => b, default: () => false }),
  retries: Annotation<number>({ reducer: (_a, b) => b, default: () => 0 }),
  needsReview: Annotation<boolean>({ reducer: (_a, b) => b, default: () => false }),
  tasks: Annotation<Array<{ title: string; dueAt?: string }>>({ reducer: (a, b) => [...a.filter((x) => !b.some((y) => y.title === x.title)), ...b], default: () => [] }),
  reminders: Annotation<Array<{ title: string; dueAt?: string; googleEventId?: string; id?: string; status: string }>>({ reducer: (a, b) => [...a.filter((x) => !b.some((y) => y.title === x.title)), ...b], default: () => [] }),
  progress: Annotation<Array<{ node: string; state: string; retry: number }>>({ reducer: (a, b) => [...a, ...b], default: () => [] }),
});
type State = typeof S.State;

const deliverableSchema = z.object({ markdown: z.string(), tasks: z.array(z.object({ title: z.string(), dueAt: z.string().optional() })).default([]), reminders: z.array(z.object({ title: z.string(), dueAt: z.string().optional() })).default([]) });
const managerSchema = z.object({ satisfactory: z.boolean(), feedback: z.string() });
const categorySchema = z.object({ category: z.enum(["Classroom", "Work Meeting", "Brainstorming", "Day-to-Day"]), confidence: z.number().min(0).max(1) });
const dayTypeSchema = z.object({ type: z.enum(["doctor_appointment", "medical_shop", "economic"]), note: z.string() });
export async function classifyTranscript(transcript: string) {
  return getModel().withStructuredOutput(categorySchema).invoke(`Classify this transcript as Classroom, Work Meeting, Brainstorming, or Day-to-Day. Preserve code-mixed text verbatim; select Day-to-Day for doctor/medical/economic personal conversations. Return confidence.\n\n${transcript}`);
}

const descriptions: Record<string, string> = {
  classroom_agent: "Coordinate the classroom analysis and give the branch agents clear priorities from the transcript and retrieved classroom context. Return a short coordination note.",
  notes_gen_agent: "Organize the classroom transcript into a learning outline and pass the topic structure downstream.",
  class_overview_gen_agent: "Create a class overview with subject, lecture number/date, topics, objective, and prerequisites or what to know.",
  lecture_summary_gen_agent: "Summarize every topic in lecture order. For each include what, why, how, one example, and takeaway.",
  formula_derivation_provider_agent: "List formulas, define variables, state when to use each, show derivations, a solved example, and assumptions. Do not invent formulas absent from the source unless clearly identified as researched context.",
  important_concepts_explainer_agent: "Explain definitions in simpler words; compare confusable concepts; include rules, properties, principles, and connections.",
  infographic_generator_agent: "Choose useful visual forms for the lecture and tell child agents which concepts need visualization.",
  mindmap_gen_agent: "Create a hierarchical text mind map of the lecture concepts.",
  flashcard_gen_agent: "Create concise question/answer flashcards from the lecture.",
  flowchart_gen_agent: "Create a Mermaid flowchart only where a process is described; otherwise write Not needed and explain briefly.",
  graph_gen_agent: "Create a Mermaid chart specification only where the lecture has a relationship, trend, or numeric data that benefits from a graph; otherwise write Not needed.",
  resource_gatherer_agent: "Identify specific lecture topics that need extra learning material and pass grounded search queries downstream.",
  video_resource_research_agent: "Find relevant YouTube learning videos for the named lecture topics. Include title, channel, URL, and why it helps.",
  text_resource_research_agent: "Find credible written learning resources for the named lecture topics. Include title, publisher, URL, and why it helps.",
  classroom_important_dates_collector_agent: "Extract only explicit class dates, exam dates, assignment deadlines, and schedules. Use Not mentioned when absent.",
  classroom_reminder_setter_agent: "Turn explicit class dates and deadlines into calendar reminders; never infer a date or time.",
  summary_synthesizer_agent: "Synthesize a concise standalone lecture summary in the selected output language. This summary is also stored in App context.",
  work_meeting_agent: "Coordinate the meeting analysis with relevant retrieved work context and identify its outcomes.",
  meeting_summarizer_agent: "Write the overview, decisions, details, team updates, follow-ups, things to remember, and a personalized summary.",
  to_do_list_gen_agent: "Extract concrete tasks, owners, and explicit due dates. Keep tasks as structured items too.",
  work_meeting_important_dates_collector_agent: "Extract only explicit meeting deadlines, due dates, dates, and times. Use Not mentioned when absent.",
  work_meeting_reminder_setter_agent: "Turn explicit work meeting deadlines into calendar reminders; never infer a date or time.",
  tech_researcher_agent: "Research technologies, guides, and resources relevant to the extracted work tasks.",
  brainstorming_agent: "Coordinate the brainstorm analysis and preserve its intent and open-ended ideas.",
  brainstorm_summary_gen_agent: "Summarize the core idea, ideas discussed, decisions, problems, technologies, unresolved questions, personalized summary, and alternate approaches.",
  brainstorm_tech_researcher_agent: "Research modules, libraries, hardware, and apps discussed, with official documentation links.",
  similar_products_researcher_agent: "Find similar products and document their limitations, pros, and cons.",
  suggestion_agent: "Use similar product research to suggest concrete ways the idea could stand out.",
  day_to_day_agent: "Coordinate the personal conversation analysis and its selected branch.",
  day_to_day_classifier_agent: "Classify the personal conversation as doctor's appointment, medical shop, or economic. Return its class in the summary.",
  doctor_summarizer_agent: "Summarize the appointment, prescribed tests, symptoms, reports, and medicine timing. Use only stated facts.",
  note_taker_agent: "Record medicine names and timing, tests, and explicit shopping or appointment notes.",
  medicine_research_agent: "Research only named medicines using reliable sources. State common purpose and source links, and finish: Confirm with your doctor or pharmacist.",
  list_maker_agent: "Create a buying/selling list from the conversation. Preserve quantities and mark unstated details Not mentioned.",
  manager_agent: "Review every branch output against the transcript and category requirements. Satisfactory means complete, grounded, readable, and no fabricated facts. If anything is missing, feedback must name the exact corrections.",
  md_merger_context_gen_agent: "Merge the accepted agent outputs into a clean Markdown document with a useful title, section headings, source links, and no unsupported facts.",
};

const researchNodes = new Set(["video_resource_research_agent", "text_resource_research_agent", "tech_researcher_agent", "brainstorm_tech_researcher_agent", "similar_products_researcher_agent", "suggestion_agent", "medicine_research_agent"]);
const contextNodes = new Set(["classroom_agent", "notes_gen_agent", "infographic_generator_agent", "resource_gatherer_agent", "class_overview_gen_agent", "lecture_summary_gen_agent", "formula_derivation_provider_agent", "important_concepts_explainer_agent", "mindmap_gen_agent", "flashcard_gen_agent", "flowchart_gen_agent", "graph_gen_agent", "video_resource_research_agent", "text_resource_research_agent", "work_meeting_agent", "meeting_summarizer_agent", "to_do_list_gen_agent", "tech_researcher_agent"]);

async function createAgentNode(name: string) {
  return async (state: State) => {
    const llm = getModel().withStructuredOutput(deliverableSchema);
    const source = state.transcript;
    let research = "";
    if (researchNodes.has(name)) {
      const search = await researchWeb(`${name.replaceAll("_", " ")}: ${source.slice(0, 900)} ${state.context.slice(0, 250)}`);
      research = JSON.stringify(search).slice(0, 9000);
    }
    const context = contextNodes.has(name) ? state.context : "";
    const feedback = state.managerFeedback ? `Manager review feedback to address on this retry: ${state.managerFeedback}` : "";
    const prompt = `You are the ${name}. ${descriptions[name]}\n\nOutput language: ${state.language}. Preserve source names and code-mixed language verbatim where quoted. Only treat transcript facts as facts; write \"Not mentioned\" when missing. Preserve uncertain medicines, dates, and numbers with a VERIFY label. Medical information must include \"Confirm with your doctor or pharmacist.\" Never invent a deadline.\n\nTranscript:\n${source}\n\nRelevant App context:\n${context || "None"}\n\nVerified web research results (if any):\n${research || "No web research for this agent."}\n\n${feedback}\n\nReturn Markdown deliverable plus explicit tasks/reminders found in source. Only include dated reminders where the transcript provides a date/time.`;
    const result = await llm.invoke(prompt);
    const newTasks = (result.tasks ?? []).map((task) => ({ ...task, source: name }));
    const newReminders: Array<{ title: string; dueAt?: string; googleEventId?: string; id?: string; status: string }> = (result.reminders ?? []).map((reminder) => ({ ...reminder, status: "queued" }));
    if (name === "summary_synthesizer_agent") await addAppContext({ userId: state.userId, conversationId: state.conversationId, category: state.category, markdown: result.markdown });
      if (name === "classroom_reminder_setter_agent" || name === "work_meeting_reminder_setter_agent") {
      const due = state.tasks.filter((task) => task.dueAt);
      const oauth = await calendarClient(state.userId);
      for (const task of due) {
        if (!oauth) {
          newReminders.push({ title: task.title, dueAt: task.dueAt, status: "queued" });
          continue;
        }
        try {
          const event = await oauth.events.insert({ calendarId: "primary", requestBody: { summary: task.title, description: `From a Manan AI ${state.category} conversation.`, start: { dateTime: task.dueAt }, end: { dateTime: new Date(new Date(task.dueAt!).getTime() + 30 * 60_000).toISOString() } } });
          newReminders.push({ title: task.title, dueAt: task.dueAt, googleEventId: event.data.id ?? undefined, status: "set" });
        } catch { newReminders.push({ title: task.title, dueAt: task.dueAt, status: "queued" }); }
      }
      await Promise.all(newReminders.map(async (r) => {
        const existing = await Reminder.findOne({ userId: state.userId, conversationId: state.conversationId, title: r.title });
        if (existing) { r.id = String(existing._id); r.status = existing.status; r.googleEventId = existing.googleEventId; return; }
        const doc = await Reminder.create({ userId: state.userId, conversationId: state.conversationId, title: r.title, dueAt: r.dueAt, status: r.status, googleEventId: r.googleEventId });
        r.id = String(doc._id);
        if (r.status === "queued") await Task.create({ userId: state.userId, conversationId: state.conversationId, title: r.title, dueAt: r.dueAt, status: "queued", source: name });
        return doc;
      }));
    }
    return { outputs: { [name]: result.markdown }, tasks: newTasks, reminders: newReminders, progress: [{ node: name, state: "completed", retry: state.retries }] };
  };
}

async function calendarClient(userId: string) {
  const { default: connectDB, User } = await import("@/lib/db"); await connectDB();
  const user = await User.findOne({ clerkId: userId }).lean() as { googleTokens?: { access_token?: string; refresh_token?: string; expiry_date?: number } } | null;
  if (!user?.googleTokens || !process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) return null;
  const auth = new google.auth.OAuth2(process.env.GOOGLE_CLIENT_ID, process.env.GOOGLE_CLIENT_SECRET, process.env.GOOGLE_REDIRECT_URI);
  auth.setCredentials(user.googleTokens);
  return google.calendar({ version: "v3", auth });
}

const app: any = new StateGraph(S);
app.addNode("listener_agent", async (s: State) => ({ progress: [{ node: "listener_agent", state: "completed", retry: s.retries }] }));
app.addNode("classifier_agent", async (s: State) => {
  const result = await classifyTranscript(s.transcript);
  return { category: s.requestedCategory || result.category, confidence: result.confidence, progress: [{ node: "classifier_agent", state: "completed", retry: s.retries }] };
});
app.addNode("classroom_context", async (s: State) => ({ context: await retrieveAppContext({ userId: s.userId, query: s.transcript, category: "Classroom" }), progress: [{ node: "classroom_context", state: "completed", retry: s.retries }] }));
app.addNode("work_meeting_context", async (s: State) => ({ context: await retrieveAppContext({ userId: s.userId, query: s.transcript, category: "Work Meeting" }), progress: [{ node: "work_meeting_context", state: "completed", retry: s.retries }] }));
for (const name of Object.keys(descriptions).filter((key) => key !== "manager_agent" && key !== "day_to_day_classifier_agent" && key !== "md_merger_context_gen_agent")) app.addNode(name, await createAgentNode(name));
app.addNode("day_to_day_classifier_agent", async (s: State) => {
  const result = await getModel().withStructuredOutput(dayTypeSchema).invoke(`Classify this personal conversation as exactly one of doctor_appointment, medical_shop, or economic. Use doctor_appointment for a doctor's visit; medical_shop for discussing medicines or buying health products; economic for buying/selling, shopping, money, or personal finance. Preserve words exactly and state the selected class in a short note.\nTranscript:\n${s.transcript}`);
  return { dayToDayType: result.type, outputs: { day_to_day_classifier_agent: result.note }, progress: [{ node: "day_to_day_classifier_agent", state: "completed", retry: s.retries }] };
});
app.addNode("manager_agent", async (s: State) => {
  const result = await getModel().withStructuredOutput(managerSchema).invoke(`Review the complete work from each branch against the full source and required category output. Satisfactory only if complete and grounded.\nCategory: ${s.category}\nSource:\n${s.transcript}\nBranch outputs:\n${JSON.stringify(s.outputs)}\nPrior feedback: ${s.managerFeedback}`);
  const nextRetries = result.satisfactory ? s.retries : s.retries + 1;
  return { managerSatisfactory: result.satisfactory, managerFeedback: result.feedback, retries: nextRetries, needsReview: !result.satisfactory && nextRetries >= 2, progress: [{ node: "manager_agent", state: result.satisfactory ? "approved" : nextRetries >= 2 ? "needs_review" : "redo", retry: nextRetries }] };
});
app.addNode("md_merger_context_gen_agent", async (s: State) => {
  const result = await getModel().withStructuredOutput(deliverableSchema).invoke(`Create the final Markdown output in ${s.language}. Merge and structure these agent outputs without dropping useful details. Keep factual claims grounded in the transcript or linked research, show missing information as Not mentioned, label uncertain names/numbers/dates VERIFY, preserve the transcript's code-mixed quotes, and include source links.\nTranscript:\n${s.transcript}\nCategory: ${s.category}\nAccepted outputs:\n${JSON.stringify(s.outputs)}`);
  await addAppContext({ userId: s.userId, conversationId: s.conversationId, category: s.category, markdown: result.markdown });
  return { outputs: { final: result.markdown }, progress: [{ node: "md_merger_context_gen_agent", state: "completed", retry: s.retries }] };
});

app.addEdge("__start__", "listener_agent"); app.addEdge("listener_agent", "classifier_agent");
app.addConditionalEdges("classifier_agent", (s: State) => ({ Classroom: "classroom_context", "Work Meeting": "work_meeting_context", Brainstorming: "brainstorming_agent", "Day-to-Day": "day_to_day_agent" }[s.category as keyof typeof starts] ?? "day_to_day_agent"));
app.addEdge("classroom_context", "classroom_agent"); app.addEdge("work_meeting_context", "work_meeting_agent");

const entries: Record<string, string[]> = {
  classroom_agent: ["notes_gen_agent", "infographic_generator_agent", "resource_gatherer_agent", "classroom_important_dates_collector_agent", "summary_synthesizer_agent"],
  notes_gen_agent: ["class_overview_gen_agent", "lecture_summary_gen_agent", "formula_derivation_provider_agent", "important_concepts_explainer_agent"],
  infographic_generator_agent: ["mindmap_gen_agent", "flashcard_gen_agent", "flowchart_gen_agent", "graph_gen_agent"],
  resource_gatherer_agent: ["video_resource_research_agent", "text_resource_research_agent"],
  work_meeting_agent: ["meeting_summarizer_agent", "to_do_list_gen_agent", "work_meeting_important_dates_collector_agent"],
  to_do_list_gen_agent: ["tech_researcher_agent"],
  brainstorming_agent: ["brainstorm_summary_gen_agent", "brainstorm_tech_researcher_agent", "similar_products_researcher_agent"],
  similar_products_researcher_agent: ["suggestion_agent"],
  doctor_summarizer_agent: [],
  day_to_day_agent: ["day_to_day_classifier_agent"],
};
for (const [start, ends] of Object.entries(entries)) if (ends.length) app.addEdge(start, ends);
app.addConditionalEdges("day_to_day_classifier_agent", (s: State) => s.dayToDayType === "doctor_appointment" ? ["doctor_summarizer_agent", "note_taker_agent", "medicine_research_agent"] : ["list_maker_agent"]);

const completionGroups: Record<string, string[]> = {
  classroom: ["class_overview_gen_agent", "lecture_summary_gen_agent", "formula_derivation_provider_agent", "important_concepts_explainer_agent", "mindmap_gen_agent", "flashcard_gen_agent", "flowchart_gen_agent", "graph_gen_agent", "video_resource_research_agent", "text_resource_research_agent", "classroom_reminder_setter_agent", "summary_synthesizer_agent"],
  work: ["meeting_summarizer_agent", "tech_researcher_agent", "work_meeting_reminder_setter_agent"],
  brainstorm: ["brainstorm_summary_gen_agent", "brainstorm_tech_researcher_agent", "suggestion_agent"],
  doctor: ["doctor_summarizer_agent", "note_taker_agent", "medicine_research_agent"],
  list: ["list_maker_agent"],
};
app.addEdge("classroom_important_dates_collector_agent", "classroom_reminder_setter_agent");
app.addEdge("work_meeting_important_dates_collector_agent", "work_meeting_reminder_setter_agent");
for (const group of Object.values(completionGroups)) app.addEdge(group, "manager_agent");

const starts: Record<string, string[]> = {
  Classroom: entries.classroom_agent,
  "Work Meeting": entries.work_meeting_agent,
  Brainstorming: entries.brainstorming_agent,
  "Day-to-Day": ["day_to_day_classifier_agent"],
};
app.addConditionalEdges("manager_agent", (s: State) => {
  if (s.managerSatisfactory || s.needsReview) return "md_merger_context_gen_agent";
  return starts[s.category].map((node) => new Send(node, { ...s, managerFeedback: s.managerFeedback }));
});
app.addEdge("md_merger_context_gen_agent", END);

let compiled: any;
export async function getGraph() {
  if (compiled) return compiled;
  if (!process.env.REDIS_URL) throw new Error("REDIS_URL is required for LangGraph checkpoints");
  const checkpointer = await RedisSaver.fromUrl(process.env.REDIS_URL);
  compiled = app.compile({ checkpointer });
  return compiled;
}

export async function runTranscript(state: Omit<State, "context" | "outputs" | "managerFeedback" | "managerSatisfactory" | "retries" | "needsReview" | "tasks" | "reminders" | "progress" | "confidence" | "dayToDayType">, onProgress?: (item: { node: string; state: string; retry: number }) => void) {
  const graph = await getGraph();
  const config = { configurable: { thread_id: state.threadId }, recursionLimit: 220 };
  const initial = { ...state, outputs: {}, retries: 0, managerFeedback: "", managerSatisfactory: false, needsReview: false, progress: [], tasks: [], reminders: [], context: "", confidence: 0 };
  for await (const update of await graph.stream(initial, { ...config, streamMode: "updates" })) {
    for (const [node, value] of Object.entries(update)) {
      const event = (value as { progress?: Array<{ node: string; state: string; retry: number }> } | undefined)?.progress?.at(-1);
      onProgress?.(event ?? { node, state: "running", retry: 0 });
    }
  }
  return (await graph.getState(config)).values as State;
}
