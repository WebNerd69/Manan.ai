# Codebase Architecture Guide

This guide is for agents and engineers entering the repository. It describes the current implementation, its boundaries, and the normal request and audio flows. The product is backend-first; `app/agents/listener/microphoneListener.ts` is a browser-side integration helper, not a UI.

## Runtime and boundaries

- `app/api/**/route.ts` handles HTTP input/output. Routes validate request bodies, call Clerk auth, delegate to services, and format errors.
- `app/services/` contains application behavior. It coordinates repositories and integrations but should not instantiate vendor SDK clients.
- `app/repositories/` owns MongoDB collection operations and user-scoped queries.
- `app/setups/` owns vendor clients and bootstrap code. Add new SDK clients here, then expose a typed getter or adapter to services/server code.
- `app/agents/` contains per-node LangGraph components and their prompts/schemas. Shared model invocation lives in `agents/shared/runAgent.ts`.
- `app/graphs/` defines graph state, node identity, registry, and orchestration. Graph topology is the source of execution order and retry behavior.
- `app/server/server.ts` is the persistent Node process that runs Next and attaches Socket.IO. `app/scripts/start.ts` sets production mode before importing it.
- `app/config/` validates environment variables and selects Gemini model IDs. `app/types/` contains shared Zod contracts, events, errors, logging, and retry helpers.

Keep the direction of dependencies: routes → services → repositories/setups; graph → agents → shared services/setups. SDK construction stays in `setups/`.

## File tree

```text
.
├── app/
│   ├── agents/
│   │   ├── brainstorming/{brainstorming,brainstormingManager,brainstormingMdMergerContextGen,brainstormingTechResearcher,similarProductsResearcher,suggestion,summaryGen}/
│   │   ├── classroom/{classroom,classOverviewGen,classroomImportantDatesCollector,classroomManager,classroomMdMergerContextGen,classroomReminderSetter,flashcardGen,flowchartGen,graphGen,importantConceptsExplainer,infographicGenerator,lectureSummaryGen,mindmapGen,notesGen,relatedFormulaDerivationProvider,resourceGatherer,summarySynthesizer,textResourceResearch,videoResourceResearch}/
│   │   ├── classifier/classifier/
│   │   ├── contextRetrieval/{classroomContext,workMeetingContext}/
│   │   ├── conversationAgent/
│   │   ├── dayToDay/{dayToDayClassifier,dayToDayManager,dayToDayMdMergerContextGen,listMaker,medicineResearch,noteTaker,summarizer}/
│   │   ├── listener/{listener/,microphoneListener.ts}
│   │   ├── shared/runAgent.ts
│   │   └── workMeeting/{meetingSummarizer,toDoListGen,workMeeting,workMeetingImportantDatesCollector,workMeetingManager,workMeetingMdMergerContextGen,workMeetingReminderSetter,workMeetingTechResearcher}/
│   ├── api/
│   │   ├── appContext/search/route.ts
│   │   ├── calendar/{connect,callback}/route.ts
│   │   ├── chatAgent/route.ts
│   │   ├── conversations/route.ts
│   │   ├── conversations/[id]/{route.ts,outputs/route.ts,run/route.ts,transcript/route.ts}
│   │   ├── health/route.ts
│   │   └── reminders/{route.ts,[id]/undo/route.ts}
│   ├── config/{env.config.ts,models.config.ts}
│   ├── docs/{api.md,architecture.md,assumptions.md,events.md,open-questions.md}
│   ├── graphs/{agentNodeRegistry.ts,main.graph.ts,nodeNames.ts,state.ts}
│   ├── repositories/{conversations.repository.ts,outputs.repository.ts}
│   ├── scripts/{generateAgentScaffold.ts,runGraph.ts,start.ts}
│   ├── server/server.ts
│   ├── services/{appContext,calendar,conversations,http,reminders}/
│   ├── setups/{auth,cache,calendar,db,graph,llm,memory,realtime,transcription,webSearch}/
│   ├── tests/{fixtures/transcripts,unit}/
│   └── types/{events.ts,lib/{errors,logger,retry}.ts}
├── .env.example
├── next.config.ts
├── package.json
├── proxy.ts
├── tsconfig.json
└── vitest.config.ts
```

Each agent folder normally has `<name>.agent.ts`, `<name>.prompt.ts`, `<name>.schema.ts`, `<name>.test.ts`, and `index.ts`. The listener is intentionally different: mic capture is in `microphoneListener.ts`; `listener.agent.ts` computes transcript quality and does not call a model.

## Main flows

### Microphone to transcript

1. A browser caller invokes `startMicrophoneListener` with the app URL, Clerk token, and unique session ID.
2. The helper asks for mic permission, captures mono audio, resamples to 16 kHz, converts to signed 16-bit little-endian PCM, and emits 800-sample (50 ms) chunks.
3. Socket.IO authenticates the handshake with Clerk in `setups/realtime/socketio.setup.ts`. The namespace is `/transcription`.
4. `server/server.ts` validates each event, keys sessions by authenticated user plus session ID, and forwards binary audio to `setups/transcription/assemblyai.setup.ts`.
5. AssemblyAI Streaming v3 `Turn` messages are converted into `transcript:partial` events with word timestamps/confidence. On stop, `transcript:final` includes transcript text, segments, and quality. The caller can submit that text and segments to `POST /api/conversations`.
6. `audio:ack`, `session:resume`, and `session:resumed` provide ordered-chunk acknowledgement and reconnection recovery. Disconnected sessions are closed after a short grace period.

The AssemblyAI key is server-only (`ASSEMBLYAI_API_KEY`). Do not connect to AssemblyAI directly from browser code or expose that key. Event shapes are in `app/types/events.ts`; the wire contract is explained in `app/docs/events.md`.

### HTTP conversation to graph output

1. A Clerk-authenticated caller creates a conversation through `POST /api/conversations`. Transcript text, language, and optional timestamped segments are saved through `services/conversations` and `repositories/conversations.repository.ts`.
2. `POST /api/conversations/[id]/run` validates ownership, creates/resumes a run, and streams LangGraph progress as SSE.
3. `graphs/main.graph.ts` runs the transcript-quality listener, classifier, then the selected category branch. It uses MongoDB checkpoints from `setups/graph/langgraphCheckpointer.setup.ts`.
4. Model-backed nodes use `setups/llm/gemini.setup.ts` through shared agent execution. Research nodes use Tavily. Managers can loop over their diagram-defined work up to `MANAGER_MAX_RETRIES`.
5. Outputs are persisted by the output repository. Category merger/synthesis nodes save final markdown and add it to Redis Iris LangCache through `services/appContext`.
6. The caller reads conversation details or node outputs through the corresponding GET routes.

### Chat and reminders

- `/api/chatAgent` delegates to the conversation agent. Chat retrieves user-scoped App Context, uses Redis Iris Agent Memory for session memory, and persists chat records in MongoDB.
- Reminder services derive deterministic idempotency keys, store pending/created reminder records, and call Google Calendar setup methods. OAuth token handling and encryption live in `services/calendar`.

## Folder responsibilities

| Path | What belongs here |
| --- | --- |
| `app/api` | Thin route handlers, request schemas, auth, status codes, SSE/JSON shaping |
| `app/services` | Use cases and integration orchestration |
| `app/repositories` | Mongo reads/writes, indexes, and ownership filters |
| `app/setups` | Lazy SDK clients, transport adapters, environment-backed connection settings |
| `app/agents` | One component per graph node; prompt, structured response schema, and node function |
| `app/graphs` | State reducers, node registry, conditional routing, retries, checkpoint compilation |
| `app/config` | Zod environment validation and model selection |
| `app/types` | Shared event/request contracts and infrastructure helpers |
| `app/tests` | Unit tests and transcript fixtures; fixtures are inputs, never fake model outputs |
| `app/docs` | API, event, workflow assumptions, architecture, and integration notes |

## Where to change things

- Add or edit a node: update its agent component, `graphs/nodeNames.ts`, and `graphs/agentNodeRegistry.ts`; then update `graphs/main.graph.ts` if topology changes.
- Add a route: create a `route.ts` under `app/api`, validate at the edge, authorize the user, and delegate to a service.
- Add a vendor integration: put client creation in `app/setups/<vendor>/`; keep secrets in `.env.example` as names only and validate them in `config/env.config.ts`.
- Change an event: update its Zod schema in `app/types/events.ts` and document direction/payload in `app/docs/events.md`.
- Change the graph's PDF interpretation: update `app/docs/assumptions.md` as well as the actual graph edges.
- Regenerate agent boilerplate: use the TypeScript script `npm run generate:agents`; it skips generating a model-backed listener.

## Local commands

- `npm run dev`: custom Next + Socket.IO server in development.
- `npm start`: custom server in production mode; build first with `npm run build`.
- `npm run typecheck`: strict TypeScript check.
- `npm test`: Vitest unit suite.
- `npm run run:graph -- classroom`: invoke the real graph against a fixture (also accepts `workMeeting`, `brainstorming`, or `dayToDay`; external credentials are required).
- `npm run generate:agents`: regenerate agent scaffolds and graph registry.

Read `app/docs/assumptions.md` before changing category edges; the drawn PDF relationships override ambiguous prose. Read `app/docs/open-questions.md` before changing Redis provisioning assumptions.
