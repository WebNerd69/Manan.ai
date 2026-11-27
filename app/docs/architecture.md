# Backend architecture

Backend-only Next.js App Router service with a persistent custom Node server for Socket.IO. Route handlers validate requests, authenticate the Clerk user, and delegate to services. Services use MongoDB repositories and setup-owned integrations. Graph nodes are distinct LangGraph nodes; each category graph is compiled with persistent checkpointing and emits run progress through the stream contract.

The listener is not a generative agent: a browser helper captures microphone audio, resamples it to 16 kHz mono PCM, and sends 50 ms chunks over Socket.IO. The custom server streams those chunks to AssemblyAI Streaming v3 and forwards partial/final turns with confidence metadata.

MongoDB is the source of truth for conversations, transcripts, runs, outputs, tasks, reminders, chats, and credentials. Redis Iris LangCache is a retrieval index of finished markdown and Redis Iris Agent Memory stores chat session memory. Never hydrate an App Context result without checking user ownership in MongoDB.

No UI code is part of this repository.
