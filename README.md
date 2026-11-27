# Manan AI

Manan AI turns a live conversation into editable, category-specific notes, saves the finished Markdown to MongoDB and Redis LangCache, and lets the signed-in user ask questions against their own App context.

## Run locally

1. Install Node.js 20.9 or newer, MongoDB, and Redis with the modules required by the LangGraph Redis checkpointer.
2. Copy `.env.example` to `.env.local` and add credentials for the services you use.
3. Create a Clerk application and set its publishable and secret keys.
4. Create a Redis LangCache cache. Configure its `userId`, `conversationId`, and `category` attributes before using the app.
5. Set up a Google OAuth web client and add the redirect URL from `GOOGLE_REDIRECT_URI` to its authorized redirect URIs. Enable the Google Calendar API.
6. Run `npm install`, then `npm run dev`.

The local app runs at `http://localhost:3000`. Sign in through Clerk. The Settings panel shows which required services have credentials configured. MongoDB, Redis, Clerk, a model API, Wispr transcription, and LangCache are needed for end-to-end processing; Tavily enables the research agents, and Google Calendar enables event creation. Missing integrations return visible errors or queue reminders. The app does not insert demo conversations or fabricated agent results.

## Services and environment variables

| Service | Variables | Purpose |
| --- | --- | --- |
| Clerk | `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` | Authentication and user-scoped routes |
| MongoDB | `MONGODB_URI` | User profiles, conversations, per-agent Markdown, tasks, reminders, and chat records |
| Redis | `REDIS_URL` | LangGraph thread checkpoints and Redis-backed conversation memory |
| Model provider | `LLM_API_KEY`, `LLM_BASE_URL`, `LLM_MODEL` | Classification, individual agent calls, supervision, final Markdown, and conversation chat |
| Wispr stream | `WISPR_WS_URL`, `WISPR_API_KEY` | Live 16 kHz mono PCM transcription stream |
| Redis LangCache | `LANGCACHE_URL`, `LANGCACHE_API_KEY`, `LANGCACHE_ID` | Store completed Markdown and retrieve user-scoped App context |
| Tavily | `TAVILY_API_KEY` | Web research for the named research agents |
| Google Calendar | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, optional `GOOGLE_OAUTH_STATE_SECRET` | User-authorized calendar reminders |

### Wispr streaming contract

The Socket.IO server forwards audio only to the configured `WISPR_WS_URL`; it does not substitute a local or sample transcription. The endpoint must accept an `Authorization: Bearer …` header, a JSON `session.start` message (`session_id`, `format: pcm_s16le`, `sample_rate: 16000`, `language: auto`), raw signed 16-bit mono PCM audio frames, and a JSON `session.stop` message. It should return `transcript.partial` / `transcript.final` JSON events with `text` and optional `language`, `confidence`, and `words` (`text`, `confidence`).

If your Wispr account exposes a different streaming API contract, point `WISPR_WS_URL` at its compatible endpoint or adapt the forwarding protocol in `server.ts`. An unconfigured or incompatible provider fails visibly; there is no mock transcript path.

## Workflow graph

Every named agent is a separate LangGraph node. The graph routes listener → classifier → the selected category, preserves the listed parallel branches, joins them at the manager, and reruns those branches with manager feedback up to two times. Accepted outputs pass to the Markdown merger/context generator. Classroom and work meeting context are retrieved from LangCache only on their respective paths. Day-to-day classification routes doctor appointments to the three medical agents and medical shop/economic conversations to the list maker.

The graph stores checkpoints by `threadId` in Redis. Each agent call uses the configured model provider. Research agents call Tavily. A completed final Markdown and the classroom quick recap are embedded by LangCache's API and kept in MongoDB as category outputs. Chat retrieves context constrained by the authenticated `userId`, retains session history in Redis, persists chat turns in MongoDB, and returns source categories/conversation IDs with the answer.

## Security and behavior

- API routes require a Clerk identity and scope MongoDB queries by that identity.
- Google Calendar tokens are held on that user's MongoDB profile and are requested with the Calendar events scope.
- The user reviews the transcript and category before processing. Under-30-word recordings and low-confidence category guesses require correction or retry.
- Agent instructions require `Not mentioned` for absent transcript facts, preserve code-mixed source text, and flag uncertain names, dates, numbers, and medicine details.
- Reminders without a connected Calendar are persisted as queued tasks. Connected reminders can be undone from the results view.
- Do not commit `.env.local` or real credentials.

## Main implementation

- `server.ts` — Next.js and Socket.IO server; authenticated Wispr audio relay
- `src/lib/graph.ts` — LangGraph nodes, explicit fan-out/join edges, review loop, context retrieval, and Markdown persistence
- `src/app/api/` — Clerk-scoped run, classify, chat, conversation, Calendar, and reminder routes
- `src/app/page.tsx` — recording, transcript review, outputs, context library, reminder, and chat screens
