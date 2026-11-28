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
- `proxy.ts`: Clerk request protection and public route patterns; unauthenticated page requests retain their local path/query as the sign-in return URL, while API requests stay JSON 401s.
- `src/components/layout/UserMenu.tsx`: Clerk-backed profile/sign-out menu; explicit sign-out clears cached personal data, recording/chat drafts, and active recorder sockets.
- `src/providers/AppProviders.tsx`: React Query, theme, and toast providers.
- `src/components/layout/`: responsive app shell, nav, user menu, theme control, page heading.
- `src/components/layout/RunTracker.tsx`: keeps run event streams attached from the authenticated shell, shows active runs, and links to completed work.
- `src/components/outputs/RunProgress.tsx`: maps replayed run events onto product stages and an expandable node list grouped by workflow branch.
- `src/components/recording/Recorder.tsx`: live capture with transcript editing, capability-based batch mode, in-memory local audio capture, AssemblyAI refinement/revert, and conversation/run submission.
- `src/components/conversations/Dashboard.tsx`: conversation listing and search/filter surface.
- `src/components/outputs/`: workspace and safe markdown rendering.
- `src/components/outputs/classroom/`: typed flashcard, React Flow/Dagre mind map and flowchart, and Recharts graph renderers; malformed or legacy structured payloads fall back to agent markdown. Markdown headings are shown as section cards for classroom overview/formulas/concepts and brainstorming/day-to-day outputs, while research nodes expose validated source URLs as resource cards.
- `src/components/chat/`, `reminders/`, `settings/`: corresponding product surfaces. Reminders are grouped by status, with optimistic undo, conversation-scoped reminder views, and Google Calendar connect; Settings shows user-scoped Calendar status and theme controls.
- `src/hooks/`: React Query hooks for conversations and transcription capabilities.
- `src/lib/apiClient.ts`: typed same-origin JSON fetch, Zod response parse, normalized API errors.
- `src/lib/sse.ts`, `src/hooks/useRunStream.ts`: replayable run event subscription with `Last-Event-ID` reconnect and event validation.
- `src/lib/nodeLabels.ts`: frontend labels, workflow group and short descriptions for every graph node; `nodeLabels.test.ts` asserts topology coverage.
- `src/types/client.ts`: frontend-facing mirrored schemas.
- `src/styles/globals.css`, `components.json`, `src/components/ui/`: Tailwind/shadcn foundation and current primitives.
- `public/audio-capture.worklet.js`: worklet that forwards float audio frames to the TypeScript mic helper.

## Audio capture contract

The browser obtains microphone permission, creates an AudioWorklet, converts worklet float frames to mono 16 kHz PCM16, and emits ordered 800-sample chunks (50 ms) on the `/transcription` Socket.IO namespace. `getToken` is a callback so the socket can get a fresh Clerk token when it reconnects. An expired session redirects through Clerk with the current route as its return URL; any in-progress transcript stays in sessionStorage and is restored on `/record`. Explicit sign-out clears that draft and disposes the microphone socket. The AssemblyAI key and SDK remain server-side. See `app/docs/events.md` for wire payloads.

The listener must remain ordinary browser audio/socket code, not a LangChain node. `app/agents/listener/listener/` is the graph's separate transcript-quality node. The browser keeps only transcript text in sessionStorage as a draft; do not persist microphone audio there or in MongoDB.

## Deliberate dependency choices

UI primitives use local shadcn-style components and Radix primitives. Other dependencies currently in use include TanStack Query, Clerk, Socket.IO client, React Markdown with GFM/math/KaTeX, Lucide, Sonner, next-themes, React Flow/Dagre, and Recharts. These provide focused work areas; avoid adding another UI kit. Keep raw HTML disabled in Markdown rendering and validate external link protocols.

`src/components/ui/` provides the requested local primitives: button, card, tabs, badge, input, textarea, select, label, switch, dialog, drawer, sheet, dropdown-menu, tooltip, skeleton, sonner, scroll-area, separator, progress, alert, collapsible, accordion, avatar, toggle-group, sidebar, chart, command, and popover. They are local Radix/shadcn-style wrappers using the repository's installed dependencies; the shadcn registry CLI could not fetch remote templates in the restricted network environment.

## Differences and follow-up work

The requested product brief is broader than what is implemented. Verify these before depending on them:

1. Graph execution is detached from the GET SSE stream. MongoDB stores monotonically sequenced run events, the conversation has an atomic active-run lock, and the subscriber replays after `Last-Event-ID`. Execution is independent of browser lifetime but still runs in the custom Node process; a process crash/restart recovery worker is not implemented.
2. Upstream AssemblyAI close events trigger a bounded reconnect cycle. Audio chunks are buffered and re-sent in sequence; global turn order and word timestamps use each upstream stream's audio offset. The browser receives `session:reconnecting` / `session:upstream-ready`. Browser/network socket resume remains separate and uses the `lastSeq` acknowledgement protocol.
3. Batch audio transcription uploads directly to AssemblyAI and exposes a user-scoped status endpoint; MongoDB stores the job reference and normalized transcript, not the audio. The recorder holds batch audio only in memory and polls until the transcript is ready.
4. `/api/chatAgent` is consumed as SSE; chat sessions and recent messages have user-scoped read endpoints. Verify history paging before increasing the 200-message window.
5. Work Meeting tasks have user-scoped GET/PATCH routes and a completion checklist; settings persist output language, timezone, spoken-language hints, and keyterms. When no timezone has been saved, Settings and recording use the device timezone from `Intl.DateTimeFormat()`.
6. Output rendering uses category-specific ordering, section-card layouts, source-resource cards, flags, transcript correction/re-run, a dedicated Work Meeting task view, and Day-to-Day subcategory filtering. Classroom flashcards, mind maps, flowcharts, and numeric graphs have structured renderers; malformed or older payloads retain safe markdown fallback. Section cards derive from agent markdown headings without inventing output data. Transcript review is editable and shows confidence-colored spans in reading order; low-confidence words are amber. The recorder captures local audio in memory, supports AssemblyAI refine/revert, requests a screen wake lock, supports microphone selection and active input swaps, and displays level/quality feedback.
7. The reminder view supports grouped statuses, source-conversation links, undo with optimistic rollback, and Google Calendar connect. Settings reads `/api/calendar/status`, which reports only whether the current user's credential record exists; it does not expose token data.
8. Chat supports all-conversation or single-conversation scope, stop, retry by reusing the composer, Enter to send, and Shift+Enter for a new line. Citation links carry the source node and open the corresponding workspace output tab.
9. UI tests and manual viewport review at 375, 768, and 1280 px have not been performed. Automated API/unit coverage and build/type checks are documented in the phase change log.

When one of these capabilities is implemented, update this status, `app/docs/api.md`, and `app/docs/changes-frontend-phase.md` in the same change.

## Browser and deployment constraints

Microphone APIs and AudioWorklet require a secure context (HTTPS or localhost) and browser support. Phone testing against a remote development server therefore requires an HTTPS tunnel. Socket.IO uses the same origin as the custom server; exclude `/socket.io` from page auth middleware matching and authenticate the namespace handshake with a Clerk token. Any API error handling must preserve the server's neutral 403/404 behavior and must not disclose cross-user resource existence.
