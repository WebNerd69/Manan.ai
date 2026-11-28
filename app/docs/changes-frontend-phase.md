# Frontend phase change log

## Current baseline

- Added the root App Router client route groups for marketing, Clerk sign-in/sign-up, dashboard, recording, conversation workspace, chat, reminders, and settings.
- Added the `src/` client structure, global Tailwind tokens, local shadcn-style button/card primitives, Clerk/React Query/theme/toast providers, and same-origin typed API client.
- Added basic conversation and transcription-capability queries, dashboard/workspace surfaces, safe Markdown rendering, and initial recording/chat/reminder/settings pages.
- Reused `app/agents/listener/microphoneListener.ts` for browser recording. Updated Clerk socket authentication to support fetching a fresh token on reconnect.
- Migrated microphone capture from deprecated `ScriptProcessorNode` to `AudioWorkletNode`. The worklet is `public/audio-capture.worklet.js`; the helper still sends mono 16 kHz PCM16 audio in 50 ms chunks.
- Extended session-start validation and AssemblyAI session setup to accept language hints and keyterms. Unsupported live language hints emit a warning while supported hints are forwarded to AssemblyAI.
- Added `app/api/transcription/capabilities/route.ts` for current streaming/batch capability metadata.
- Added `app/docs/frontend.md` and expanded the codebase/architecture guides to distinguish shipped code from pending requirements.
- Decoupled graph execution from the POST response. `POST .../run` now claims an active run lock and returns JSON; `GET .../run/stream` replays persisted MongoDB `runEvents` using `Last-Event-ID`.
- Added frontend SSE parsing and run tracking, replay on reconnect, workspace node progress, and category selection to resume an interrupted classifier run.
- Added a staged workspace progress view with retry feedback and an expandable branch-grouped view of all workflow nodes; the timeline uses persisted run events and the shared node-label registry.
- Scoped workspace output retrieval to the active/latest run and added re-run / re-run-as-category actions, preventing old run outputs from appearing alongside a new run. Added print-friendly output styling.
- The output endpoint now selects the highest attempt for each node in that run, so manager retries do not create duplicate workspace tabs while attempt records remain stored.
- Added AssemblyAI upstream close recovery: buffer pending audio, retry a new stream with capped backoff, preserve global turn ordering, and offset word timestamps. Added connection-state events to the microphone helper and recorder.
- Added multipart batch transcription and user-scoped job polling. The server forwards audio to AssemblyAI without storing audio bytes, maps word confidence/timestamps to the shared transcript shape, and the recorder captures locally when a selected language lacks live support or live connection startup fails.
- Added user-scoped task read/update and settings read/update APIs; the settings page saves transcription preferences, the recorder restores them, and Work Meeting workspaces expose task completion controls.
- Replaced the chat placeholder with the real POST SSE stream, source links, recent session list, and persisted messages. Added user-scoped chat history routes.
- Added global active-run chips in the authenticated shell; they maintain replayable SSE subscriptions across route navigation, refresh the conversation list while runs are active, and link to completed work.
- Added in-memory audio capture alongside live Socket.IO transcription. Record-then-transcribe audio remains available for a user-triggered AssemblyAI refinement pass; the prior transcript can be restored, and the audio remains in memory only.
- Added transcript correction and save/re-run controls to the conversation workspace, with category-specific output ordering, safe source links, and the required medical-research reminder.
- Added supported screen wake lock while recording and low-confidence transcript span callouts.
- Rebuilt reminders as status groups with source conversation links, an optimistic undo action with rollback, and Google Calendar connect. Calendar OAuth success and errors return to `/reminders` for a toast.
- Added a Clerk-scoped Calendar status endpoint that returns only a boolean, covered by a route test, and exposed Calendar status and theme selection in Settings.
- Made the device timezone the default when a user has no saved timezone preference; an explicit timezone remains editable and persists through the settings endpoint.
- Added all-conversation or single-conversation chat scope, stop, keyboard submit behavior, and composer retry after an error.
- Added a jsdom component test for reminder grouping, source links, and optimistic undo.
- Added Zod structured output contracts for flashcards, nested mind maps, flowcharts, and numeric charts. Added client-rendered flashcards, responsive React Flow/Dagre diagrams and Recharts plots, with markdown fallback for old or malformed payloads. Added schema, renderer fallback, and flashcard interaction tests.
- Added content-section cards for classroom overview/formulas/concepts and brainstorming/day-to-day outputs, plus safe resource cards for cited source URLs. Layouts use existing agent markdown and do not introduce fabricated results; parser behavior has unit coverage.
- Added a conversation-scoped reminders API filter and workspace reminder panel with grouped statuses and undo; route and component coverage verify scoping and the undo flow.
- Added local Radix/shadcn-style wrappers for the requested component set. The registry CLI could not reach `ui.shadcn.com` in the restricted network environment, so wrappers use the already installed Radix, Vaul, cmdk, and Recharts dependencies.
- Corrected the outputs client adapter to flatten the node-keyed payload actually returned by `/api/conversations/[id]/outputs`, with a contract regression test.
- Added a jsdom chat-stream hook test for token accumulation and validated source citations.
- Extracted and tested capability-driven live/batch mode selection and the backend-configured word-count gate. Transcript review now shows low-confidence spans inline in reading order and keeps the text editor available.
- Added regression coverage for the API client's 409 mapping and preserved active run IDs.
- Added microphone input enumeration and selection, active input replacement without resetting the live socket session, local audio routing that stays continuous across device swaps, an accessible input level meter, sustained low-quality feedback, and a recording background-tab notice.
- Added a pre-run category override and kept processing enabled when an optional local refinement recording is available; the dashboard now filters conversations by category.
- Added optional `sourceNode` metadata to streamed chat citations and deep links that open the matching conversation output.
- Added a Clerk-backed account menu with explicit sign-out cleanup for React Query personal data, session drafts, and active microphone sockets. API 401 responses return through Clerk sign-in to the interrupted route; `/record` shows when a transcript draft was restored.
- Updated protected page middleware to pass the local path and query into Clerk's sign-in redirect, with protocol-relative return URL rejection and unit coverage.
- Reconciled the capability language catalog with AssemblyAI's current model documentation, including all 99 Universal-2 batch languages and the documented Javanese code (`jw`); added catalog regression tests. Account-specific model entitlement remains a deployment validation.
- Persisted the graph's existing Day-to-Day subcategory on conversation completion and filtered the workspace to the matching doctor-visit, medicine-notes, or buy/sell-list outputs without changing the graph.
- Updated `dev` and `start` to preload Node's `AsyncLocalStorage` constructor before Next 16 initialization, preventing the custom server startup invariant under the configured Node 24 runtime.

## Remaining frontend work

- Domain-specific typed JSON contracts remain future work for markdown-only agents; their outputs use heading-based cards, with cited research URLs shown separately.
- Add the remaining component coverage and complete browser QA at 375, 768, and 1280 px in light and dark modes.
- Add restart-resilient graph execution for custom Node process crashes; browser disconnects are already decoupled from a running process.

Update this document alongside `app/docs/api.md` whenever one of these API contracts changes. The graph node/edge topology must remain unchanged.
