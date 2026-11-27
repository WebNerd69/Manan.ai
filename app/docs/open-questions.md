# Open integration questions

- Which Redis Iris Agent Memory store ID and Redis LangCache cache ID, host, and API keys are provisioned? The adapters use the documented Redis REST contracts. Configure the LangCache attributes `userId`, `category`, `contextId`, `conversationId`, and `sourceNode` when provisioning the cache; otherwise adds with those attributes will be rejected.
- LangGraph JS has a MongoDB checkpointer package, but confirm the deployed MongoDB server version and durability/index requirements before production use.
- Redis LangCache must be provisioned with server-side vectorisation and the `userId` attribute. The query filters by `userId` and Mongo hydration checks ownership again; cross-user retrieval stays a release blocker.
