# Frontend architecture and implementation status

This document supplements [`codebase-guide.md`](./codebase-guide.md) with frontend-specific decisions and the difference between the requested product behavior and the current implementation. Root `app/` remains the App Router directory; all new UI logic belongs in `src/`.

## Layering

```text
app/(marketing|auth|app) route files
              ↓
src/components (page UI)
              ↓
src/hooks + src/providers + src/lib + src/types
              ↓
same-origin API JSON / SSE / Socket.IO
```

Client components must not import `app/services`, `app/repositories`, server setup files, or provider SDKs. The legacy browser microphone helper lives at `app/agents/listener/microphoneListener.ts`; it is browser-safe and is reused by the recorder. The separate `app/agents/listener/listener/` module is a graph node for transcript quality.

## Current implementation map

- `app/layout.tsx`: Clerk root provider, metadata, document, and client providers.
- `app/(marketing)/page.tsx`, `app/(auth)/**/page.tsx`, `app/(app)/**/page.tsx`: landing, Clerk auth, and authenticated routes. Route files should stay thin.
- `proxy.ts`: Clerk request protection and public route patterns.
- `src/providers/AppProviders.tsx`: React Query, theme, and toast providers.
- `src/components/layout/`: responsive app shell, nav, user menu, theme control, page heading.
- `src/components/recording/Recorder.tsx`: live capture with transcript editing and conversation/run submission.
- `src/components/conversations/Dashboard.tsx`: conversation listing and search/filter surface.
- `src/components/outputs/`: workspace and safe markdown rendering.
- `src/components/chat/`, `reminders/`, `settings/`: corresponding product surfaces.
- `src/hooks/`: React Query hooks for conversations and transcription capabilities.
- `src/lib/apiClient.ts`: typed same-origin JSON fetch, Zod response parse, normalized API errors.
- `src/lib/sse.ts`, `src/hooks/useRunStream.ts`: replayable run event subscription with `Last-Event-ID` reconnect and event validation.
- `src/types/client.ts`: frontend-facing mirrored schemas.
- `src/styles/globals.css`, `components.json`, `src/components/ui/`: Tailwind/shadcn foundation and current primitives.
- `public/audio-capture.worklet.js`: worklet that forwards float audio frames to the TypeScript mic helper.

## Audio capture contract

The browser obtains microphone permission, creates an AudioWorklet, converts worklet float frames to mono 16 kHz PCM16, and emits ordered 800-sample chunks (50 ms) on the `/transcription` Socket.IO namespace. `getToken` is a callback so the socket can get a fresh Clerk token when it reconnects. The AssemblyAI key and SDK remain server-side. See `app/docs/events.md` for wire payloads.

The listener must remain ordinary browser audio/socket code, not a LangChain node. `app/agents/listener/listener/` is the graph's separate transcript-quality node. The browser keeps only transcript text in sessionStorage as a draft; do not persist microphone audio there or in MongoDB.

## Deliberate dependency choices

UI primitives use local shadcn-style components and Radix primitives. Other dependencies currently in use include TanStack Query, Clerk, Socket.IO client, React Markdown with GFM/math/KaTeX, Lucide, Sonner, next-themes, React Flow/Dagre, and Recharts. These provide focused work areas; avoid adding another UI kit. Keep raw HTML disabled in Markdown rendering and validate external link protocols.

The repository's current UI primitive files are only `button.tsx` and `card.tsx`; `components.json` configures generation. Do not assume the entire requested shadcn component list has been generated.

## Differences and follow-up work

The requested product brief is broader than what is implemented. Verify these before depending on them:

1. Graph execution is detached from the GET SSE stream. MongoDB stores monotonically sequenced run events, the conversation has an atomic active-run lock, and the subscriber replays after `Last-Event-ID`. Execution is independent of browser lifetime but still runs in the custom Node process; a process crash/restart recovery worker is not implemented.
2. Upstream AssemblyAI close events trigger a bounded reconnect cycle. Audio chunks are buffered and re-sent in sequence; global turn order and word timestamps use each upstream stream's audio offset. The browser receives `session:reconnecting` / `session:upstream-ready`. Browser/network socket resume remains separate and uses the `lastSeq` acknowledgement protocol.
3. Batch audio transcription uploads directly to AssemblyAI and exposes a user-scoped status endpoint; MongoDB stores the job reference and normalized transcript, not the audio. The recorder holds batch audio only in memory and polls until the transcript is ready.
4. `/api/chatAgent` streams replies, but durable chat history read endpoints and client stream consumption need completion/verification. The chat page must not show fabricated assistant messages.
5. Tasks CRUD and persisted user settings endpoints are absent. The settings screen should not imply local preferences are server-synced.
6. The product brief calls for output-specific classroom/work/day-to-day visualizations, editable transcript refinement, confidence highlighting, wake lock/background warning, device selection, and robust recording states. The current UI is a smaller initial implementation.
7. The brief requests 375, 768, and 1280 px responsive review and UI tests. Add and run those checks when completing the corresponding views.

When one of these capabilities is implemented, update this status, `app/docs/api.md`, and `app/docs/changes-frontend-phase.md` in the same change.

## Browser and deployment constraints

Microphone APIs and AudioWorklet require a secure context (HTTPS or localhost) and browser support. Phone testing against a remote development server therefore requires an HTTPS tunnel. Socket.IO uses the same origin as the custom server; exclude `/socket.io` from page auth middleware matching and authenticate the namespace handshake with a Clerk token. Any API error handling must preserve the server's neutral 403/404 behavior and must not disclose cross-user resource existence.
