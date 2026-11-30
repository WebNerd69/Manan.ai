# Manan AI

Manan AI turns conversations into useful notes, research, reminders, and next steps. It supports classroom sessions, work meetings, brainstorming, and day-to-day conversations.

## Start in one command

Install Docker Desktop, then run:

```sh
docker compose up --build
```

Open [http://localhost:3000](http://localhost:3000). The app and its MongoDB service start without a `.env` file or vendor keys. The landing page and app shell remain available; integrations show setup notices until configured. To stop the app, press Ctrl+C or run `docker compose down`.

For local Node development, use Node 22 and run `npm ci && npm run dev`.

## Optional keys

| Feature | Environment variable(s) | What appears when missing |
| --- | --- | --- |
| Google Gemini | `GEMINI_API_KEY` | Google API key notice; processing and chat are disabled. |
| Clerk authentication | `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` | Authentication key notice; sign-in is unavailable and protected APIs return 503. |
| MongoDB | `MONGODB_URI` | Health reports `not_configured`; data operations report the missing key. Docker Compose supplies MongoDB automatically. |
| Redis Iris agent memory | `REDIS_IRIS_AGENT_MEMORY_URL`, `REDIS_IRIS_AGENT_MEMORY_TOKEN`, `REDIS_IRIS_AGENT_MEMORY_STORE_ID` | App context is skipped; completed data remains saved in MongoDB. |
| Redis Iris LangCache | `REDIS_IRIS_LANGCACHE_URL`, `REDIS_IRIS_LANGCACHE_TOKEN`, `REDIS_IRIS_LANGCACHE_CACHE_ID` | Semantic cache is skipped; MongoDB remains the source of truth. |
| AssemblyAI | `ASSEMBLYAI_API_KEY` | AssemblyAI key notice; recording/transcription is disabled. |
| Tavily research | `TAVILY_API_KEY` | Tavily key notice and research-unavailable output flags. |
| Google Calendar | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google Calendar credentials notice; connect is disabled. |

See [`.env.example`](.env.example) for optional model names, OAuth URLs, research limits, and tuning values. Empty values and obvious placeholders count as unset. Never commit real credentials.

## Architecture

The `src/` tree contains the Next.js browser experience, hooks, and shared UI. The root `app/` tree contains App Router pages and APIs, services, repositories, integration setups, and the TypeScript custom server. The custom server runs Next.js and Socket.IO on the same `0.0.0.0:3000` listener. MongoDB stores application records and graph checkpoints. Vendor integrations are created lazily when their features are used. `/api/health` reports configured feature booleans and MongoDB state without returning secret values.

The multi-agent graph classifies each transcript and routes it to the selected workflow: classroom, work meeting, brainstorming, or day-to-day. Specialized agents produce structured outputs; manager nodes review the results and can retry their existing branch within the configured limit. Research agents use Tavily when configured. The graph topology is documented in [the architecture guide](app/docs/codebase-architecture.md).

## Original work

This repository contains a substantial hand-built TypeScript application. `scripts/loc.sh` counts the authored lines by area and excludes generated shadcn UI primitives, tests, build output, dependencies, and lockfiles. Approximate current source counts:

<!-- LOC_COUNTS_START -->
- Agents: approximately 1,943 lines
- Graph and state: approximately 1,410 lines
- Services and repositories: approximately 1,582 lines
- Lazy integrations: approximately 646 lines
- Frontend components, hooks, and libraries: approximately 6,296 lines
- Research logic: approximately 1,526 lines (included within the agents and services counts)
<!-- LOC_COUNTS_END -->

The major authored areas include the conversation and category agents, the LangGraph routing and state, domain services and MongoDB repositories, lazy vendor setups, React components and hooks, and the research planning and source-validation logic. The UI primitives in `src/components/ui/` are excluded from the frontend count.

## Make the GitHub repository public

I have not changed the repository's visibility. When you are ready, use **GitHub → Settings → Danger Zone → Change visibility**, or run:

```sh
gh repo edit <owner>/<repo> --visibility public --accept-visibility-change-consequences
```

## License

MIT. See [LICENSE](LICENSE).
