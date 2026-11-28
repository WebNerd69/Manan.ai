# Manan AI Codebase Architecture

This document is the navigation and ownership guide for the current repository. It is written for engineers and coding agents who need to make changes without confusing browser audio capture with the LangGraph workflow, changing graph topology by accident, or crossing client/server boundaries.

For endpoint payloads, see [api.md](./api.md). For socket and run event payloads, see [events.md](./events.md). For the workflow's intended semantics, read [assumptions.md](./assumptions.md) before changing agents or graph behavior. The older [codebase-guide.md](./codebase-guide.md) has additional operational notes.

## 1. System overview

Manan AI is a TypeScript application built with Next.js App Router. Root `app/` owns route definitions and server-side code. `src/` owns client UI, hooks, and browser-side utilities. A custom Node server runs Next.js and Socket.IO on the same origin so browser microphone chunks can be relayed to AssemblyAI without exposing the AssemblyAI API key.

```text
Browser
  ├── Next.js pages + React UI (root app/ routes, src/ components)
  ├── HTTP JSON APIs (app/api)
  ├── SSE run-event replay (app/api/.../run/stream)
  └── Socket.IO audio stream (/transcription)
                   │
          Custom Node server (app/server/server.ts)
             ├── Next.js request handling
             └── Socket.IO session/auth + AssemblyAI relay
                   │
       ┌───────────┴────────────────────────────────────────┐
       │                                                    │
  API/services                                      LangGraph workflow
       │                                                    │
  MongoDB repositories/checkpointer                 app/graphs + app/agents
  Redis Iris context + memory                       Gemini, Tavily, reminders
  Clerk auth                                        Google Calendar
```

### Runtime and ownership boundaries

| Area | Owns | Must not own |
| --- | --- | --- |
| `app/` route pages and API routes | Next routing, server request boundaries, auth, validation, response framing | Client-only stateful UI implementations |
| `src/` | React views, browser state, same-origin HTTP/SSE/socket client behavior | MongoDB, Clerk server auth, vendor secrets, Node-only SDK calls |
| `app/services/` | Application use cases and coordination | Low-level reusable database query details |
| `app/repositories/` | MongoDB persistence and user-scoped reads/writes | UI logic or vendor SDK initialization |
| `app/setups/` | Infrastructure and vendor client configuration | Request-specific authorization decisions |
| `app/graphs/` | Stable node IDs, graph state, topology and routing | Frontend presentation decisions |
| `app/agents/` | LangGraph node behavior, prompts, output schemas, agent tests | Browser audio capture except the explicitly named microphone helper |

`@/` aliases from repository root; `@src/` aliases to `src/`. Keep root `app/`; do not add a competing `src/app/` router.

## 2. Repository file tree

The tree below lists source and configuration files and describes ownership. Repeated agent module internals are represented by the module naming convention in the next section. Build output, dependencies, local secrets, and generated files are intentionally omitted.

```text
.
├── app/
│   ├── (marketing)/page.tsx                         # Public landing page
│   ├── (auth)/sign-in/[[...sign-in]]/page.tsx       # Clerk sign-in page
│   ├── (auth)/sign-up/[[...sign-up]]/page.tsx       # Clerk registration page
│   ├── (app)/                                       # Authenticated route group
│   │   ├── layout.tsx                               # Authenticated shell
│   │   ├── loading.tsx, error.tsx                   # Route loading/error states
│   │   ├── dashboard/page.tsx                       # Conversation dashboard route
│   │   ├── record/page.tsx                          # Recording route
│   │   ├── conversations/[id]/page.tsx              # Conversation workspace route
│   │   ├── chat/page.tsx                            # Chat route
│   │   ├── reminders/page.tsx                       # Reminders route
│   │   └── settings/page.tsx                        # Settings route
│   ├── api/                                         # HTTP route handlers
│   │   ├── health/route.ts                          # Health check
│   │   ├── conversations/route.ts                   # List/create conversations
│   │   ├── conversations/[id]/route.ts              # Read one conversation
│   │   ├── conversations/[id]/outputs/route.ts      # Read graph outputs
│   │   ├── conversations/[id]/transcript/route.ts   # Update transcript
│   │   ├── conversations/[id]/run/route.ts          # Start/claim a graph run
│   │   ├── conversations/[id]/run/stream/route.ts   # Replay/subscribe to run events
│   │   ├── chatAgent/route.ts                       # Stream assistant chat response
│   │   ├── chat/sessions/route.ts                   # List chat sessions
│   │   ├── chat/sessions/[sessionId]/messages/route.ts # Read session messages
│   │   ├── appContext/search/route.ts               # Search user App Context
│   │   ├── tasks/route.ts                           # Work Meeting task operations
│   │   ├── settings/route.ts                        # Read/update preferences
│   │   ├── reminders/route.ts                       # List reminders
│   │   ├── reminders/[id]/undo/route.ts             # Undo reminder completion
│   │   ├── calendar/connect/route.ts                # Begin Google Calendar OAuth
│   │   ├── calendar/status/route.ts                 # Return connected state only
│   │   ├── calendar/callback/route.ts               # Complete Calendar OAuth
│   │   └── transcription/                           # Capabilities + batch APIs
│   ├── agents/                                      # LangGraph nodes and shared agent code
│   │   ├── listener/microphoneListener.ts           # Browser mic/socket capture helper (not a graph node)
│   │   ├── listener/listener/                       # Transcript quality/sufficiency graph node
│   │   ├── shared/runAgent.ts                       # Shared LLM invocation/output validation
│   │   ├── classifier/classifier/                   # Top-level category classifier
│   │   ├── conversationAgent/                       # Chat agent
│   │   ├── contextRetrieval/                        # Classroom and Work Meeting context agents
│   │   ├── classroom/                               # Classroom category nodes (listed below)
│   │   ├── workMeeting/                             # Work Meeting category nodes (listed below)
│   │   ├── brainstorming/                           # Brainstorming category nodes (listed below)
│   │   └── dayToDay/                                # Day to Day category nodes (listed below)
│   ├── graphs/
│   │   ├── main.graph.ts                            # Graph topology, edges and routing
│   │   ├── agentNodeRegistry.ts                     # Stable node ID -> implementation mapping
│   │   ├── nodeNames.ts                             # Canonical node IDs
│   │   └── state.ts                                 # Shared state schema and reducers
│   ├── services/
│   │   ├── appContext/appContext.service.ts         # Redis LangCache indexing/search
│   │   ├── calendar/                                # OAuth coordination and token crypto
│   │   ├── conversations/conversations.service.ts  # Conversation use cases
│   │   ├── http/response.service.ts                 # Shared HTTP response/error helpers
│   │   ├── reminders/reminders.service.ts           # Reminder/Calendar use cases
│   │   ├── runs/runExecution.service.ts             # Background graph execution and run state
│   │   ├── runs/runEvents.service.ts                # Persist and replay run events
│   │   └── transcription/assemblyaiBatch.service.ts # Batch transcription jobs
│   ├── repositories/                                # Mongo data access
│   │   ├── conversations.repository.ts
│   │   ├── outputs.repository.ts
│   │   ├── settings.repository.ts
│   │   └── tasks.repository.ts
│   ├── setups/                                      # Infra/vendor adapters
│   │   ├── auth/clerk.setup.ts
│   │   ├── cache/redisIrisLangCache.setup.ts
│   │   ├── calendar/googleCalendar.setup.ts
│   │   ├── db/mongodb.setup.ts
│   │   ├── graph/langgraphCheckpointer.setup.ts
│   │   ├── llm/gemini.setup.ts
│   │   ├── memory/redisIrisAgentMemory.setup.ts
│   │   ├── realtime/socketio.setup.ts
│   │   ├── transcription/assemblyai.setup.ts
│   │   └── webSearch/tavily.setup.ts
│   ├── server/server.ts                             # Custom Next.js + Socket.IO server
│   ├── scripts/
│   │   ├── start.ts                                 # Production server launcher
│   │   ├── runGraph.ts                              # Run a category graph with a transcript fixture
│   │   ├── generateAgentScaffold.ts                 # Generate agent scaffold/registry entries
│   │   └── node-preload.cjs                         # Runtime preload for tsx/custom server
│   ├── config/                                      # Environment, models, transcription capabilities
│   ├── types/events.ts                              # Socket and run event contracts
│   ├── types/lib/                                   # Shared errors, logging and retry helpers
│   ├── tests/unit/                                  # Backend/API/integration unit tests
│   ├── tests/fixtures/transcripts/                  # Sample transcript inputs
│   ├── docs/                                        # Architecture and API documentation
│   ├── layout.tsx                                   # Root document, Clerk, global styles/providers
│   └── manifest.ts                                  # PWA manifest
├── public/
│   ├── audio-capture.worklet.js                     # AudioWorklet microphone frame capture
│   └── icon.svg                                     # App icon
├── src/
│   ├── components/
│   │   ├── chat/                                    # Chat view and composer
│   │   ├── conversations/                           # Dashboard/list view
│   │   ├── feedback/                                # Offline and user feedback components
│   │   ├── layout/                                  # App shell, page header, global run tracker
│   │   ├── outputs/                                 # Conversation output workspace and renderer
│   │   │   ├── classroom/                           # Flashcards, graph canvas, charts
│   │   │   └── workMeeting/                         # Task list renderer
│   │   ├── recording/                               # Recorder and transcript editor
│   │   ├── reminders/                               # Reminder management UI
│   │   ├── settings/                                # User settings UI
│   │   └── ui/                                      # Shared accessible UI primitives
│   ├── hooks/                                       # React Query and socket/SSE data hooks
│   ├── lib/                                         # API client, SSE, labels, transcription modes, helpers
│   ├── providers/AppProviders.tsx                   # Query client, theme and toast providers
│   ├── styles/globals.css                           # Tailwind/global styles and React Flow styles
│   └── types/                                       # Client API and structured output Zod schemas
├── proxy.ts                                         # Clerk request protection
├── components.json                                  # UI generator configuration
├── package.json                                     # Scripts and dependencies
├── next.config.ts                                   # Next configuration
├── postcss.config.mjs                               # Tailwind/PostCSS configuration
├── tsconfig.json                                    # TypeScript paths/options
└── vitest.config.ts                                 # Vitest configuration
```

### Agent inventory

Each named agent folder generally contains `<name>.agent.ts` (node function), `<name>.prompt.ts` (model instructions), `<name>.schema.ts` (Zod/structured output contract), `<name>.test.ts` (node tests), and `index.ts` (export). Some older/specialized nodes may omit one of those files. The category subfolders are:

- `classroom`: `classOverviewGen`, `classroom`, `classroomImportantDatesCollector`, `classroomManager`, `classroomMdMergerContextGen`, `classroomReminderSetter`, `flashcardGen`, `flowchartGen`, `graphGen`, `importantConceptsExplainer`, `infographicGenerator`, `lectureSummaryGen`, `mindmapGen`, `notesGen`, `relatedFormulaDerivationProvider`, `resourceGatherer`, `summarySynthesizer`, `textResourceResearch`, `videoResourceResearch`.
- `workMeeting`: `meetingSummarizer`, `toDoListGen`, `workMeeting`, `workMeetingImportantDatesCollector`, `workMeetingManager`, `workMeetingMdMergerContextGen`, `workMeetingReminderSetter`, `workMeetingTechResearcher`.
- `brainstorming`: `brainstorming`, `brainstormingManager`, `brainstormingMdMergerContextGen`, `brainstormingTechResearcher`, `similarProductsResearcher`, `suggestion`, `summaryGen`.
- `dayToDay`: `dayToDayClassifier`, `dayToDayManager`, `dayToDayMdMergerContextGen`, `listMaker`, `medicineResearch`, `noteTaker`, `summarizer`.
- `contextRetrieval`: `classroomContext` and `workMeetingContext`.
- `classifier`: `classifier`.
- `listener/listener`: `listener`, the transcript evaluation graph node. Do not confuse it with `listener/microphoneListener.ts`, the browser capture utility.
- `conversationAgent`: chat response generation.

## 3. Frontend routes and key components

App Router pages in root `app/` are small route wrappers. Client UI lives in `src/components/`.

| URL | Route wrapper | Main client component | Responsibility |
| --- | --- | --- | --- |
| `/` | `app/(marketing)/page.tsx` | — | Public landing and signed-in navigation |
| `/sign-in`, `/sign-up` | `app/(auth)/**/page.tsx` | Clerk UI | Authentication |
| `/dashboard` | `app/(app)/dashboard/page.tsx` | `Dashboard.tsx` | Browse conversations and their processing state |
| `/record` | `app/(app)/record/page.tsx` | `Recorder.tsx` | Live/batch capture, transcript review, create and process conversation |
| `/conversations/[id]` | `app/(app)/conversations/[id]/page.tsx` | `ConversationWorkspace.tsx` | Transcript and category outputs |
| `/chat` | `app/(app)/chat/page.tsx` | `ChatPage.tsx` | Chat sessions, streaming answers and citations |
| `/reminders` | `app/(app)/reminders/page.tsx` | `RemindersPage.tsx` | Reminder list, completion/undo and Calendar state |
| `/settings` | `app/(app)/settings/page.tsx` | `SettingsPage.tsx` | Persisted user preferences |

Other important components: `AppShell.tsx` handles app navigation/layout; `RunTracker.tsx` tracks active conversation runs across route changes; `RunProgress.tsx` renders the staged progress bar and branch-grouped node status list from replayed events; `TranscriptEditor.tsx` shows editable text with confidence-marked words; `StructuredOutputRenderer.tsx` validates node output and dispatches to category renderers; `MarkdownSections.tsx` turns existing agent headings into content cards; `ResourceList.tsx` renders only validated cited URLs; `MarkdownView.tsx` renders safe markdown; `FlashcardDeck.tsx`, `GraphCanvas.tsx`, and `GraphChart.tsx` provide classroom renderers; `TaskList.tsx` displays extracted meeting tasks; `ConversationReminders.tsx` shows and undoes reminders scoped to a conversation. The recorder supports microphone selection, active input switching without restarting the transcription socket session, input-level display, and recording quality warnings.

Hooks under `src/hooks/` own client data interactions: `useConversations` loads conversation/output data, `useRunStream` subscribes to replayable SSE events, `useBatchTranscription` manages upload/job polling, `useCapabilities` selects supported transcription modes, `useChat` handles chat sessions/streaming, `useSettings` persists settings, and `useTasks` reads/updates meeting tasks. `src/lib/apiClient.ts` is the shared same-origin HTTP client. `src/types/client.ts` and `src/types/structuredOutputs.ts` validate client API/agent data.

## 4. Server APIs and layers

### API route map

| API path | Main job |
| --- | --- |
| `GET /api/health` | Process health |
| `/api/conversations` | List/create user-owned conversations |
| `/api/conversations/[id]` | Read a user-owned conversation |
| `/api/conversations/[id]/outputs` | Read output records grouped by node ID |
| `/api/conversations/[id]/transcript` | Edit the transcript |
| `/api/conversations/[id]/run` | Claim/start a graph run; return `202` or active-run `409` |
| `/api/conversations/[id]/run/stream` | Replay/subscribe to ordered run events over SSE |
| `/api/transcription/capabilities` | Report configured live/batch capabilities |
| `/api/transcription/batch`, `/api/transcription/batch/[jobId]` | Submit audio and poll batch transcription result |
| `/api/chatAgent` | Stream assistant response and source references |
| `/api/chat/sessions`, `/api/chat/sessions/[sessionId]/messages` | Chat history |
| `/api/appContext/search` | User-scoped context search |
| `/api/tasks`, `/api/settings`, `/api/reminders` | Tasks, preferences, reminders |
| `/api/reminders/[id]/undo` | Undo a reminder state change |
| `/api/calendar/status`, `/api/calendar/connect`, `/api/calendar/callback` | User-scoped Calendar connection status and OAuth |

Routes should authenticate and validate, enforce user ownership, delegate to services, and format responses. Services coordinate use cases. Repositories own MongoDB queries. Setups initialize vendor/infrastructure clients. Validate external and persisted data at boundaries with Zod.

### Infrastructure map

- **Clerk**: `app/setups/auth/clerk.setup.ts` for server identity; `proxy.ts` protects app pages and API paths. The server-derived `userId` is authoritative.
- **MongoDB**: `app/setups/db/mongodb.setup.ts`; repositories store user-scoped conversations, outputs, settings, and tasks. Run events are persisted for SSE replay. `setups/graph/langgraphCheckpointer.setup.ts` stores LangGraph checkpoints.
- **Redis Iris**: `setups/cache/redisIrisLangCache.setup.ts` and `services/appContext/appContext.service.ts` index/search output context; `setups/memory/redisIrisAgentMemory.setup.ts` stores agent memory.
- **Gemini/LangChain**: `setups/llm/gemini.setup.ts` configures models; graph nodes call through `agents/shared/runAgent.ts` or specialized node logic.
- **Tavily**: `setups/webSearch/tavily.setup.ts` provides web research tools.
- **AssemblyAI**: live socket stream uses `setups/transcription/assemblyai.setup.ts`; batch upload/polling is coordinated by `services/transcription/assemblyaiBatch.service.ts`.
- **Google Calendar**: adapter in `setups/calendar/googleCalendar.setup.ts`; OAuth flow/token encryption are in `services/calendar/`.

## 5. Audio capture and transcription

The two similarly named listener modules have different jobs:

1. **Browser helper — not a LangGraph node:** `app/agents/listener/microphoneListener.ts` is imported by the recording client. It asks for the device microphone, uses `public/audio-capture.worklet.js` to collect frames, resamples to mono 16 kHz, converts to PCM16, frames 800 samples (50 ms) per chunk, and emits them with Socket.IO to `/transcription`.
2. **Socket server:** `app/server/server.ts` installs Socket.IO; `app/setups/realtime/socketio.setup.ts` handles namespace/session setup and validates client events. `app/setups/transcription/assemblyai.setup.ts` opens and manages the server-side AssemblyAI stream. API credentials never go to the browser. Socket event names/payloads live in `app/types/events.ts` and are described in `app/docs/events.md`.
3. **Transcript UI:** `src/components/recording/Recorder.tsx` starts/stops capture, receives partial/final text, records a fallback audio blob for batch mode, permits transcript edits, and submits transcript text to the conversations API. `TranscriptEditor.tsx` displays confidence metadata where available.
4. **Batch path:** `src/hooks/useBatchTranscription.ts` uploads captured audio to `/api/transcription/batch`; the service calls AssemblyAI and the job route exposes status/result. Mode choice and minimum transcript word counting are in `src/lib/transcriptionMode.ts`.
5. **Graph listener node:** `app/agents/listener/listener/` evaluates transcript quality/sufficiency as part of the graph. It does not access a physical microphone or use Socket.IO.

Preserve the socket contract (mono, 16 kHz, PCM16, 50 ms frames) when changing live capture. Keep AssemblyAI sockets and keys on the server.

## 6. Conversation processing and graph runs

```text
Recorder
  └── POST /api/conversations (save transcript + category metadata)
       └── POST /api/conversations/[id]/run
            ├── runExecution.service claims active run
            ├── main.graph.ts executes the existing graph
            ├── nodes produce outputs/reminders/tasks
            ├── repositories persist conversation/output records
            ├── runEvents.service persists ordered status events
            └── GET /run/stream replays/subscribes via Last-Event-ID
```

`app/graphs/state.ts` defines state/reducers. `nodeNames.ts` is the canonical ID source, `agentNodeRegistry.ts` binds those IDs to functions, and `main.graph.ts` owns node connections, routing, interrupts, and category selection. The graph checkpointer uses a run-specific thread ID. A run request atomically claims the conversation; concurrent starts return `409` with the active run ID. Execution is detached from the HTTP/SSE subscriber, so disconnecting the browser does not cancel work. Mongo-backed run events support reconnect/replay by event ID. The execution process still runs inside the custom Node server; this is not an independent durable queue and process-crash recovery is not guaranteed.

**Preserve graph topology.** UI, persistence, streaming, and run lifecycle work should be implemented around the graph. Change graph nodes/edges only when the product/workflow request explicitly requires it; then update the assumptions and tests alongside it.

## 7. Other application flows

- **Chat:** `/api/chatAgent` authenticates the user, loads user-owned App Context/history, invokes `conversationAgent`, streams response and source events, and stores the exchange. Session routes read/list saved chat. Frontend stream parsing lives in `src/hooks/useChat.ts` and `src/lib/sse.ts`.
- **App Context:** graph output indexing and search are mediated by `appContext.service.ts`; retrieval must be scoped to the Clerk user and ownership verified against Mongo before returning a source.
- **Reminders and tasks:** `reminders.service.ts`, `tasks.repository.ts`, and their API routes provide reminder/meeting-task behavior. Google Calendar tokens remain server-side and are encrypted by `tokenCrypto.service.ts`.
- **Settings:** `/api/settings` delegates persistence to `settings.repository.ts`; `useSettings` and `SettingsPage` consume the same API contract.

## 8. Tests, documentation, and commands

Tests are colocated with agent and frontend modules where useful, plus backend route/service tests under `app/tests/unit/`. Transcript fixtures under `app/tests/fixtures/transcripts/` are input examples, not expected model responses. Use the project scripts:

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start custom Next.js + Socket.IO development server |
| `npm run build` | Build the Next.js application |
| `npm start` | Start the custom server in production after build |
| `npm run typecheck` | Run TypeScript checks |
| `npm test` | Run Vitest tests |
| `npm run run:graph -- classroom` | Run a category graph with configured external services |
| `npm run generate:agents` | Generate an agent scaffold and registry updates |

Documentation directory: `api.md` (HTTP contracts), `events.md` (socket/SSE event contracts), `architecture.md` (short architecture summary), `codebase-guide.md` (engineering guide), `assumptions.md` (workflow interpretation), `frontend.md` and `changes-frontend-phase.md` (client implementation notes), `open-questions.md` (provisioning and unresolved decisions).

## 9. Rules of thumb for the next agent

1. Read this document, `api.md`, `events.md`, `assumptions.md`, and `open-questions.md` before changing a cross-layer contract or graph behavior.
2. Keep browser capture in the microphone helper; never turn it into a LangGraph node or call AssemblyAI directly from browser code.
3. Keep client components in `src/`; keep secrets, Node APIs, persistence, auth decisions, and SDK clients server-side.
4. Derive the user ID from Clerk on the server and scope every personal-data query to that user.
5. Keep route handlers thin and use services/repositories/setups for their respective layers.
6. When changing API or socket payloads, update the Zod contracts, tests, and `api.md`/`events.md` together.
7. Preserve graph IDs, nodes, edges, and routing unless the user explicitly requests a workflow change.
