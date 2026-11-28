# Manan AI Backend

Backend-only implementation of Manan AI's conversation processing workflow. It uses Next.js API routes, a persistent Socket.IO server, LangGraph orchestration, MongoDB persistence, Redis Iris context and memory adapters, Gemini through LangChain, Tavily research, and Google Calendar reminders.

## Setup

1. Install Node.js 20.9 or newer and run `npm install`.
2. Copy `.env.example` to `.env.local` and provide the service credentials.
3. Set `ASSEMBLYAI_API_KEY` for live transcription.
4. Review [app/docs/open-questions.md](app/docs/open-questions.md), especially the Redis cache provisioning requirements.
5. Start the persistent server with `npm run dev` or `npm start` after building.

The HTTP API is documented in [app/docs/api.md](app/docs/api.md), events in [app/docs/events.md](app/docs/events.md), and the workflow interpretation in [app/docs/assumptions.md](app/docs/assumptions.md).

For the source tree, architecture boundaries, request flows, and file ownership, see [app/docs/codebase-architecture.md](app/docs/codebase-architecture.md).

## Checks

- `npm run typecheck`
- `npm test`
- `npm run build`

Run a real graph against a fixture with configured service credentials using `npm run run:graph -- classroom` (also accepts `workMeeting`, `brainstorming`, and `dayToDay`). Fixture transcripts are inputs only; graph outputs are produced by the configured models and integrations.

The browser integration can start microphone capture with `startMicrophoneListener` from `app/agents/listener/listener`. It streams 16 kHz PCM chunks over the authenticated Socket.IO connection; the AssemblyAI key stays on the server.
