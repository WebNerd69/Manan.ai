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
- Added AssemblyAI upstream close recovery: buffer pending audio, retry a new stream with capped backoff, preserve global turn ordering, and offset word timestamps. Added connection-state events to the microphone helper and recorder.
- Added multipart batch transcription and user-scoped job polling. The server forwards audio to AssemblyAI without storing audio bytes, maps word confidence/timestamps to the shared transcript shape, and the recorder captures locally when a selected language lacks live support or live connection startup fails.

## Not yet implemented

- Tasks CRUD, chat history endpoints, and persisted settings endpoint.
- Full capability-driven record mode, transcript refinement, low-confidence warnings/highlights, category picker, structured output views, and complete chat/history UX.
- Complete shadcn primitive generation, frontend Zod drift tests, responsive viewport review, and the requested UI tests.

Update this document alongside `app/docs/api.md` whenever one of these API contracts changes. The graph node/edge topology must remain unchanged.
