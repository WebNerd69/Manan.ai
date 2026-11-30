# Architecture

Manan AI is a TypeScript Next.js App Router application with a custom Node server that also hosts Socket.IO. Root `app/` contains routes, API handlers, the graph, agents, and backend layers. `src/` contains the client UI and client-only state/data code. The browser communicates with the server through same-origin HTTP, Server-Sent Events, and Socket.IO.

## System shape

```text
Next.js pages (app/) ─── UI/components/hooks (src/)
                                  │
                     HTTP / SSE / Socket.IO
                                  │
       ┌──────────────────────────┴──────────────────────────┐
       │                  custom Node server                 │
       │           Next.js routes + Socket.IO relay           │
       └──────────────────────────┬──────────────────────────┘
                                  │
             services / LangGraph orchestration
                    │                       │
             MongoDB & checkpoint       vendor setups
             Redis Iris Cache/Memory     AssemblyAI, Clerk,
                                        Gemini, Tavily, Google
```

Clerk identity scopes API operations and records to the current user. MongoDB is the application persistence layer; Redis Iris is used for output retrieval and chat memory. The browser never receives AssemblyAI or calendar credentials.

## Main boundaries

- `app/api/`: HTTP route handlers, input validation, authentication, authorization, and JSON/SSE response framing.
- `app/services/`: conversation, reminder, calendar, HTTP response, and App Context use cases.
- `app/repositories/`: Mongo persistence and user-scoped queries.
- `app/setups/`: vendor SDK setup and infrastructure adapters.
- `app/graphs/`: graph state, node registry, stable node IDs, and graph composition.
- `app/agents/`: LangGraph node implementations, prompts, schemas, and tests. The browser capture helper in `agents/listener/microphoneListener.ts` is an exception to this general category: it is client-side audio/socket plumbing, not an LLM node.
- `src/`: client components, hooks, providers, styles, and client-facing schemas.
- `app/docs/`: API/event contracts, graph assumptions, open questions, and codebase guide.

## Audio and graph flows

Microphone audio is captured in the browser, resampled to mono 16 kHz PCM16, and sent in 50 ms chunks over `/transcription`. The custom server validates session events and proxies the stream to AssemblyAI. Transcript turns return over Socket.IO and can then be saved as a conversation. The user starts a graph run through the conversation API; LangGraph selects a category and produces structured outputs and markdown, which are persisted and indexed for App Context.

The run POST atomically claims a conversation lock and starts execution independently from the response. A GET SSE endpoint subscribes to MongoDB-backed, monotonically sequenced run events and replays after `Last-Event-ID`. Execution survives browser disconnects while the custom Node process remains available; process crash recovery through a worker queue is not part of the current design. Keep the graph node/edge topology unchanged while extending run infrastructure.

Chat creates UUID v4 sessions on the client and persists them only on first send. Session titles are atomically locked after the first assistant reply. Redis Iris Agent Memory stores session memory; Gemini selects `retrieveAppContext`, `getTasksAndLists`, `appendChatInstruction`, and `revokeChatInstruction` tools as needed. General questions can be answered directly without retrieval.

## Chat App Context and amendments

`app/services/appContext/appContext.service.ts` builds a complete versioned markdown document for each conversation and a separate verbatim transcript document. Each includes user/conversation/category/source metadata and is chunked by headings with a context header and overlap. Full documents are stored in MongoDB `ragDocuments`; each chunk is also stored in the user-scoped MongoDB `appContext` source collection and Redis Iris LangCache. Re-indexing deletes the old conversation chunks and replaces them. LangCache attributes must be configured for `userId`, `category`, `contextId`, `conversationId`, `sourceNode`, `docId`, `version`, `kind`, `section`, `chunkIndex`, `totalChunks`, `outputId`, and `chatSessionId`; cache search always filters by `userId` and MongoDB revalidates ownership. Redis documents that cache attributes must be configured before they can be supplied to entry writes/searches, and that attribute deletion matches all supplied fields: [LangCache API reference](https://redis.io/docs/latest/develop/ai/langcache/api-reference/).

The `chatAmendments` MongoDB collection is the source of truth for chat-only overlay instructions. It contains the chat session, originating user message, optional conversation/section target, instruction type/trigger, status and timestamps. Active instructions are loaded in full on each turn and injected separately from retrieved conversation documents. Instructions do not modify workspace output or shared App Context. Redis LangCache receives separate `instruction` entries tagged with `chatSessionId`; these are not included in shared conversation retrieval. Revocation changes status to `revoked`.

Brainstorming retains its existing node and edge topology. Its product, technology, and summary nodes use `app/services/webSearch/brainstormingResearch.service.ts` over the Tavily setup: advanced searches, extracted page content, URL verification, evidence filtering, source diversity, custom progress events, and run-scoped caching/concurrency/call budgets. Defaults are 10 planned queries per researcher, 6 products, concurrency 3, 40 total Tavily calls, and a 25-second request timeout; summary alternatives use at most 3 searches. `brainstormingManagerAgent` checks trace volume and source/evidence rules and feeds precise deficiencies into the existing redo cycle. Configuration is in `.env.example` and `app/config/env.config.ts`.

The Day-to-Day graph has 47 registered nodes after the authorized addition of `dayToDaySummaryGenAgent` and `thingsToRememberAgent`. The subcategory classifier starts the existing Doctor, Medical shop, or Economic branch and runs the narrative summary in parallel. Doctor and Medical shop branches use note taker → medicine research → Things to remember; Economic runs list maker, general Things to remember, and the summary in parallel. The existing manager joins the active paths before the deterministic-order merger and App Context write. Medical side-effect claims are sourced from allowlisted Tavily results; uncertain medicine names produce a verification notice without side-effect claims.

## Canonical architecture reference

For the detailed file tree, file ownership, route map, request flows, and agent inventory, read [`codebase-architecture.md`](./codebase-architecture.md). The [codebase guide](./codebase-guide.md) has additional engineering notes. For endpoint and event payloads read [`api.md`](./api.md) and [`events.md`](./events.md). For graph interpretation, read [`assumptions.md`](./assumptions.md) before changing workflow behavior.
