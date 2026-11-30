# Manan AI Codebase Architecture Guide

This guide describes the repository as it exists now. It is intended to help another engineer or coding agent find the right layer, understand current request flows, and avoid treating planned behavior as implemented behavior. The authoritative workflow topology remains `app/graphs/main.graph.ts`, `app/graphs/agentNodeRegistry.ts`, `app/graphs/nodeNames.ts`, `app/graphs/state.ts`, and `app/docs/assumptions.md`.

## At a glance

Manan AI is a Next.js App Router application with a TypeScript backend and a growing client application. A custom Node process in `app/server/server.ts` serves Next.js and Socket.IO on the same origin. The authenticated user records speech through a browser mic helper, the server proxies audio to AssemblyAI, the transcript is stored in MongoDB, and a LangGraph run produces category-specific outputs. Outputs are also indexed in Redis Iris LangCache for App Context retrieval. Chat and reminders are separate backend use cases.

The repository has a root `app/` directory. **Do not create `src/app/`**: Next.js routing is in root `app/`; `src/` contains frontend components, hooks, providers, types, and utilities. The browser talks to the application over same-origin HTTP, SSE, or Socket.IO. Client code must not import server-only setup, repository, service, or vendor SDK modules. The exception is the explicitly browser-side microphone helper at `app/agents/listener/microphoneListener.ts`.

## Runtime and dependency direction

```text
Browser pages (root app route groups)
        │
        ├── React UI: src/components
        ├── state/data: src/hooks + src/providers
        └── same-origin HTTP / SSE / Socket.IO
                       │
             app/api route handlers
                       │
             services and graph orchestration
                 ┌─────┴──────────┐
            repositories       setups/adapters
                 │                  │
             MongoDB       Clerk, AssemblyAI, Gemini,
                           Redis Iris, Google, Tavily
```

- **Routes** (`app/api/**/route.ts`) parse and validate input, authenticate the Clerk user, scope access, delegate work, and format JSON/SSE responses.
- **Services** (`app/services/`) implement use cases and coordinate persistence and integrations.
- **Repositories** (`app/repositories/`) own MongoDB access and user-scoped queries.
- **Setups** (`app/setups/`) own vendor clients, connection configuration, and adapters. Secrets stay server-side.
- **Graph and agents** (`app/graphs/`, `app/agents/`) define the workflow and node implementations.
- **Frontend** (`src/`) consumes only the app's HTTP/SSE/socket contracts. Keep client components free from server-only imports.

Import aliases: `@/` resolves from the repository root (backend and app routes); `@src/` resolves to `src/` (frontend). Preserve both.

## File tree

The tree lists implementation files and groups repeated agent folders by category. Each named agent directory generally contains `<agent>.agent.ts`, `<agent>.prompt.ts`, `<agent>.schema.ts`, `<agent>.test.ts`, and `index.ts`.

```text
.
├── app/
│   ├── (marketing)/page.tsx                  # public landing route
│   ├── (auth)/sign-in/[[...sign-in]]/page.tsx
│   ├── (auth)/sign-up/[[...sign-up]]/page.tsx
│   ├── (app)/                                 # authenticated route group
│   │   ├── layout.tsx, loading.tsx, error.tsx
│   │   ├── dashboard/page.tsx
│   │   ├── record/page.tsx
│   │   ├── conversations/[id]/page.tsx
│   │   ├── chat/page.tsx
│   │   ├── reminders/page.tsx
│   │   └── settings/page.tsx
│   ├── api/
│   │   ├── health/route.ts
│   │   ├── conversations/route.ts
│   │   ├── conversations/[id]/route.ts
│   │   ├── conversations/[id]/outputs/route.ts
│   │   ├── conversations/[id]/transcript/route.ts
│   │   ├── conversations/[id]/run/{route.ts,stream/route.ts}
│   │   ├── chatAgent/route.ts
│   │   ├── chat/sessions/{route.ts,[sessionId]/messages/route.ts}
│   │   ├── tasks/route.ts
│   │   ├── settings/route.ts
│   │   ├── appContext/search/route.ts
│   │   ├── reminders/route.ts
│   │   ├── reminders/[id]/undo/route.ts
│   │   ├── calendar/connect/route.ts
│   │   ├── calendar/callback/route.ts
│   │   ├── transcription/capabilities/route.ts
│   │   └── transcription/batch/{route.ts,[jobId]/route.ts}
│   ├── agents/
│   │   ├── listener/microphoneListener.ts       # browser mic/socket helper
│   │   ├── listener/listener/                   # transcript quality LangGraph node
│   │   ├── shared/runAgent.ts                   # common agent execution
│   │   ├── classifier/classifier/
│   │   ├── contextRetrieval/{classroomContext,workMeetingContext}/
│   │   ├── conversationAgent/
│   │   ├── classroom/{classroom,classroomManager,classroomMdMergerContextGen,
│   │   │   classOverviewGen,classroomImportantDatesCollector,classroomReminderSetter,
│   │   │   flashcardGen,flowchartGen,graphGen,importantConceptsExplainer,
│   │   │   infographicGenerator,lectureSummaryGen,mindmapGen,notesGen,
│   │   │   relatedFormulaDerivationProvider,resourceGatherer,summarySynthesizer,
│   │   │   textResourceResearch,videoResourceResearch}/
│   │   ├── workMeeting/{workMeeting,workMeetingManager,workMeetingMdMergerContextGen,
│   │   │   meetingSummarizer,toDoListGen,workMeetingImportantDatesCollector,
│   │   │   workMeetingReminderSetter,workMeetingTechResearcher}/
│   │   ├── brainstorming/{brainstorming,brainstormingManager,
│   │   │   brainstormingMdMergerContextGen,brainstormingTechResearcher,
│   │   │   similarProductsResearcher,suggestion,summaryGen}/
│   │   └── dayToDay/{dayToDayClassifier,dayToDayManager,dayToDayMdMergerContextGen,
│   │       dayToDaySummaryGen,thingsToRemember,listMaker,medicineResearch,noteTaker,summarizer}/
│   ├── graphs/{main.graph.ts,agentNodeRegistry.ts,nodeNames.ts,state.ts}
│   ├── services/
│   │   ├── appContext/appContext.service.ts
│   │   ├── webSearch/brainstormingResearch.service.ts # bounded, traceable research helpers
│   │   ├── calendar/{calendarOAuth.service.ts,tokenCrypto.service.ts}
│   │   ├── conversations/conversations.service.ts
│   │   ├── runs/{runExecution.service.ts,runEvents.service.ts}
│   │   ├── transcription/assemblyaiBatch.service.ts
│   │   ├── reminders/reminders.service.ts
│   │   └── http/response.service.ts
│   ├── repositories/{conversations.repository.ts,outputs.repository.ts,tasks.repository.ts,settings.repository.ts}
│   ├── setups/
│   │   ├── auth/clerk.setup.ts
│   │   ├── db/mongodb.setup.ts
│   │   ├── graph/langgraphCheckpointer.setup.ts
│   │   ├── llm/gemini.setup.ts
│   │   ├── transcription/assemblyai.setup.ts
│   │   ├── realtime/socketio.setup.ts
│   │   ├── cache/redisIrisLangCache.setup.ts
│   │   ├── memory/redisIrisAgentMemory.setup.ts
│   │   ├── calendar/googleCalendar.setup.ts
│   │   └── webSearch/tavily.setup.ts
│   ├── server/server.ts                      # custom Next + Socket.IO server
│   ├── scripts/{start.ts,runGraph.ts,generateAgentScaffold.ts,node-preload.cjs}
│   ├── config/{env.config.ts,models.config.ts}
│   ├── types/events.ts
│   ├── types/lib/{errors.ts,logger.ts,retry.ts}
│   ├── tests/unit/{reminders.test.ts,state.test.ts,tenantIsolation.test.ts}
│   ├── tests/fixtures/transcripts/*.txt
│   ├── docs/{api.md,architecture.md,assumptions.md,codebase-guide.md,events.md,frontend.md,changes-frontend-phase.md,open-questions.md}
│   ├── layout.tsx                             # root document and providers
│   └── manifest.ts
├── src/
│   ├── components/
│   │   ├── ui/{button.tsx,card.tsx}
│   │   ├── layout/{AppShell.tsx,PageHeader.tsx}
│   │   ├── conversations/Dashboard.tsx
│   │   ├── recording/Recorder.tsx
│   │   ├── outputs/{ConversationWorkspace.tsx,MarkdownView.tsx}
│   │   ├── outputs/workMeeting/TaskList.tsx
│   │   ├── chat/ChatPage.tsx
│   │   ├── reminders/RemindersPage.tsx
│   │   ├── settings/SettingsPage.tsx
│   │   └── feedback/OfflineBanner.tsx
│   ├── hooks/{useCapabilities.ts,useConversations.ts,useRunStream.ts,useBatchTranscription.ts,useChat.ts,useSettings.ts,useTasks.ts}
│   ├── lib/{apiClient.ts,copy.ts,utils.ts}
│   ├── providers/AppProviders.tsx
│   ├── styles/globals.css
│   └── types/client.ts
├── public/icon.svg
├── proxy.ts                                 # Clerk route protection
├── components.json                          # shadcn/ui generator configuration
├── package.json
├── next.config.ts
├── postcss.config.mjs
├── tsconfig.json
└── vitest.config.ts
```

`node_modules/`, `.next/`, lockfiles, and local environment files are omitted. The file tree is a navigational overview; use `rg --files app src` for the exact current inventory.

## Frontend routing and component map

Root `app/layout.tsx` owns the document, Clerk provider, global styles, metadata, and `src/providers/AppProviders`. `app/(app)/layout.tsx` is the authenticated shell boundary and renders `src/components/layout/AppShell`. Route pages are intentionally thin wrappers around page components in `src/components/`.

| Route | Page implementation | Current responsibility |
| --- | --- | --- |
| `/` | `app/(marketing)/page.tsx` | Public landing page and signed-in redirect |
| `/sign-in`, `/sign-up` | `app/(auth)/**/page.tsx` | Clerk auth widgets |
| `/dashboard` | `src/components/conversations/Dashboard.tsx` | Query and display conversations |
| `/record` | `src/components/recording/Recorder.tsx` | Live mic capture, transcript draft, conversation creation and run start |
| `/conversations/[id]` | `src/components/outputs/ConversationWorkspace.tsx` | Conversation detail and output rendering |
| `/chat` | `src/components/chat/ChatPage.tsx` | Chat sessions, streamed answers, and source references |
| `/reminders` | `src/components/reminders/RemindersPage.tsx` | Reminder list surface |
| `/settings` | `src/components/settings/SettingsPage.tsx` | User preference surface |

`src/lib/apiClient.ts` is the same-origin fetch wrapper and normalizes API failures. `src/types/client.ts` holds client-facing Zod schemas/types. `src/hooks/useConversations.ts` and `useCapabilities.ts` own conversation and transcription capability queries. `src/providers/AppProviders.tsx` configures React Query, theme handling, and toast notifications. `src/components/outputs/MarkdownView.tsx` renders markdown with GFM/math plugins and does not enable raw HTML.

The frontend contains the current client implementation. For detailed component ownership and user flows, see [`codebase-architecture.md`](./codebase-architecture.md) and [`frontend.md`](./frontend.md). Before extending behavior, inspect the actual route/component and the relevant API/event contract rather than inferring functionality from a route name alone.

## Backend areas

### API routes

| Path | Purpose |
| --- | --- |
| `app/api/health/route.ts` | Liveness/health response; public |
| `app/api/conversations/route.ts` | List and create user-scoped conversations |
| `app/api/conversations/[id]/route.ts` | Read one conversation |
| `app/api/conversations/[id]/outputs/route.ts` | Read persisted graph outputs |
| `app/api/conversations/[id]/transcript/route.ts` | Edit transcript |
| `app/api/conversations/[id]/run/route.ts` | Atomically start/resume a background LangGraph run; returns JSON `202` or `409` |
| `app/api/conversations/[id]/run/stream/route.ts` | Authenticated SSE subscription/replay using `Last-Event-ID` |
| `app/api/chatAgent/route.ts` | Stream chat tokens and source citations |
| `app/api/chat/sessions/route.ts` | List the signed-in user's chat sessions |
| `app/api/chat/sessions/[sessionId]/messages/route.ts` | Read a session's latest messages |
| `app/api/tasks/route.ts`, `app/api/tasks/[id]/route.ts` | List and update user-scoped Work Meeting tasks |
| `app/api/settings/route.ts` | Read/update user preferences |
| `app/api/appContext/search/route.ts` | Search the user's App Context |
| `app/api/reminders/route.ts` | List reminders |
| `app/api/reminders/[id]/undo/route.ts` | Undo a reminder action |
| `app/api/calendar/connect/route.ts`, `callback/route.ts` | Google Calendar OAuth flow |
| `app/api/transcription/capabilities/route.ts` | Report configured transcription capability metadata |

Use `app/docs/api.md` for request examples and `app/types/events.ts` plus `app/docs/events.md` for wire-level event schemas.

### Data and integrations

- MongoDB stores user-scoped conversation, transcript, output, run, reminder, chat, and related application records. The LangGraph Mongo checkpointer stores graph state. Confirm collection usage and schema at the service/repository before changing persistence.
- Redis Iris LangCache indexes completed output markdown for retrieval. Redis Iris Agent Memory stores conversation/chat memory. Validate ownership in MongoDB before exposing retrieved context.
- AssemblyAI credentials and connection are server-side in `app/setups/transcription/assemblyai.setup.ts`; `app/server/server.ts` owns the socket event relay. Never expose the AssemblyAI key or connect to AssemblyAI from the browser.
- Clerk identity is obtained through `app/setups/auth/clerk.setup.ts` for routes and `proxy.ts` for request protection. Resource queries use the authenticated `userId`; clients must not submit an authoritative user ID.
- Gemini, Tavily, and Google Calendar adapters live under their respective `app/setups/` folders. Calendar OAuth token encryption/flow is in `app/services/calendar/`.

## Important execution flows

### Microphone to transcript

1. The browser-side `startMicrophoneListener` helper in `app/agents/listener/microphoneListener.ts` requests the device microphone and connects to Socket.IO namespace `/transcription`.
2. The helper captures mono audio, resamples it to 16 kHz PCM16, and sends 50 ms binary chunks. It emits lifecycle messages and receives transcript and acknowledgement events defined in `app/types/events.ts`.
3. Socket.IO auth and namespace setup are in `app/setups/realtime/socketio.setup.ts`. The custom server in `app/server/server.ts` validates and associates events with the Clerk user/session.
4. Server forwards audio to AssemblyAI through `app/setups/transcription/assemblyai.setup.ts`. If an upstream stream closes, it reconnects with capped backoff and buffers/replays unacknowledged chunks. Global turn IDs and word times are offset by the new stream's starting audio sequence; `session:reconnecting` / `session:upstream-ready` report connection state.
5. `Recorder.tsx` displays the transcript draft. On processing, it POSTs the transcript to `/api/conversations`, then starts `/api/conversations/[id]/run`.

The listener is **not a LangChain/LangGraph node**. `app/agents/listener/listener/` is a distinct graph node that evaluates transcript sufficiency/quality. Keep those responsibilities separate. Capture now uses `public/audio-capture.worklet.js` through `AudioWorkletNode`; the TypeScript helper resamples the received float frames and frames them into 800-sample/50 ms PCM16 chunks. Preserve the 16 kHz, mono, PCM16 socket contract when changing capture.

### Conversation to graph output

1. Conversation routes authenticate via Clerk and delegate to `services/conversations/conversations.service.ts` and `repositories/conversations.repository.ts`.
2. `POST /api/conversations/[id]/run` atomically claims `activeRunId` on the conversation and returns `202`; a second active request receives `409`. It starts detached graph execution and uses run ID as part of the LangGraph `thread_id`.
3. `app/graphs/main.graph.ts` composes the workflow from registered node functions in `agentNodeRegistry.ts`. `nodeNames.ts` supplies stable IDs; `state.ts` defines graph state and reducers. Checkpoint integration is in `setups/graph/langgraphCheckpointer.setup.ts`.
4. Category manager nodes execute category-specific work and merger/synthesis nodes persist final outputs. Output persistence belongs to the output repository and App Context service.

The graph currently registers 47 nodes. The only authorized topology extension after the original 45-node diagram is the Day-to-Day pair `dayToDaySummaryGenAgent` and `thingsToRememberAgent`; see section 9 of `assumptions.md` for branch wiring. The summary node uses the smart Gemini tier. The Things to remember medical path consumes note taker and medicine research outputs, uses configured Tavily medical domains and a per-run medicine cap, verifies each name against transcript confidence and retrieved sources, and omits claims without a retrieved source. The graph state already carries transcript-quality flags, output language, subcategory, and agent outputs, so no additional state channel is required. `npm run generate:agents` creates missing scaffold files without overwriting authored agent components and regenerates all 47 registry entries.

**Reliability note:** run execution is independent of the GET SSE subscriber. Compact events are persisted to the MongoDB `runEvents` collection with a per-run monotonic `eventId`; `GET .../run/stream` replays events after `Last-Event-ID` and closes at a terminal or category-interrupt state. Execution still depends on the custom Node process being available (this is not a separate durable worker queue).

### Chat, App Context, reminders

- `app/api/chatAgent/route.ts` accepts a client UUID v4, lazily creates a user-owned chat session on first send, loads Mongo history and Redis Agent Memory, and streams `chat:*` events. `conversationAgent` decides whether to call retrieval, live task/list, or amendment tools. First-reply titles are atomically locked.
- `app/api/chat/sessions` returns paginated lightweight session metadata; message reads and chat-amendment reads/revokes are separate user-scoped endpoints. New client sessions skip message reads.
- `app/services/appContext/appContext.service.ts` builds versioned full conversation and transcript markdown documents, stores their source in MongoDB, and chunks them by headings for user-filtered Redis Iris LangCache retrieval. Amendments live separately in `chatAmendments` and do not modify shared App Context.
- `app/services/reminders/reminders.service.ts` coordinates reminder state and Calendar actions; repositories or Mongo access in that service should remain scoped to the authenticated user.
- Calendar connection uses `/api/calendar/connect` and `/api/calendar/callback`; credentials and crypto stay in the server layers.

## Graph and agents

The four categories are `classroom`, `workMeeting`, `brainstorming`, and `dayToDay`. Each agent directory normally has:

- `*.agent.ts`: node logic and model/tool invocation.
- `*.prompt.ts`: system/user prompt content.
- `*.schema.ts`: structured output validation.
- `*.test.ts`: node behavior tests.
- `index.ts`: exported node/function where present.

`app/agents/shared/runAgent.ts` centralizes common execution concerns. `app/graphs/agentNodeRegistry.ts` maps stable node IDs to implementations; graph topology/routing belongs to `main.graph.ts`, not the frontend. **Do not add, remove, merge, or reorder nodes/edges when implementing client features.** `app/docs/assumptions.md` resolves interpretation of the workflow PDF; update it only with a corresponding intentional workflow change.

Brainstorming's product, technology, and summary research nodes use `app/services/webSearch/brainstormingResearch.service.ts` plus the Tavily adapter in `app/setups/webSearch/tavily.setup.ts`. Keep web-derived claims attached to retrieved and verified source URLs; keep speaker facts attached to transcript quotes. These paths intentionally have dedicated agent prompts and structured schemas rather than the shared transcript-only agent prompt. The Work Meeting researcher remains on its existing shared path. The existing graph streaming service forwards LangGraph `custom` writer events as user-scoped `research:progress` events, which the frontend renders through `RunProgress` and `NodeStatusList`.

## Conventions for changes

1. Read `app/docs/api.md`, `events.md`, `assumptions.md`, `architecture.md`, and `open-questions.md` before modifying a contract or graph behavior.
2. Validate request/response boundaries with Zod. Keep event schema and event documentation synchronized.
3. Keep route handlers thin. Put application behavior in services, Mongo queries in repositories, and SDK clients in setups.
4. Apply Clerk authentication and user scope server-side. Do not trust a client-provided user ID.
5. Keep browser modules under `src/`, except for the legacy browser-side microphone helper in `app/agents/listener/microphoneListener.ts`. Do not import Node APIs, database clients, services, or vendor SDKs into client components.
6. Change schemas together with UI types and API docs. If client types must mirror server schemas, add or update a drift check.
7. Preserve audio wire framing and graph topology unless the task explicitly changes them.

## Local commands

| Command | Action |
| --- | --- |
| `npm run dev` | Start custom Next.js + Socket.IO server in development |
| `npm run build` | Build Next.js for production |
| `npm start` | Start custom server in production; build first |
| `npm run typecheck` | Run strict TypeScript check |
| `npm test` | Run Vitest suite |
| `npm run run:graph -- classroom` | Run real graph against a fixture; external services/credentials are required |
| `npm run generate:agents` | Generate agent scaffolds and update agent registry |

Transcript fixtures under `app/tests/fixtures/transcripts/` are test inputs, not mocked AI outputs. Follow `app/docs/open-questions.md` for unresolved integration and provisioning decisions.
