# API

Except `/api/health` and the OAuth callback, routes require a Clerk session. Responses are JSON unless the route streams Server-Sent Events. Data is scoped by the authenticated Clerk user ID.

## Health

```sh
curl http://localhost:3000/api/health
```

## Transcription capabilities

`GET /api/transcription/capabilities` is authenticated and reports the configured streaming model, language codes, code-switching/keyterm support, batch models/languages, keyterm limits, and the minimum transcript word count. The UI uses this response to choose live or record-then-transcribe mode. The shipped code list follows AssemblyAI's [real-time model language catalog](https://www.assemblyai.com/products/streaming-speech-to-text) and [pre-recorded supported-language catalog](https://www.assemblyai.com/docs/pre-recorded-audio/supported-languages); the configured API key's entitlement still needs validation against the deployed account.

```sh
curl http://localhost:3000/api/transcription/capabilities \
  -H 'Authorization: Bearer <clerk-session-token>'
```

The Socket.IO `session:start` payload accepts optional `languageCodes` and `keyterms`. The server validates and caps both fields. Unsupported live language hints are ignored with a `transcription:warning`; they do not prevent session startup. See `events.md` for the payload details.

### Batch transcription

Send the in-memory recording as multipart form data. `languageCodes` and `keyterms` fields are JSON arrays. Audio is forwarded directly to AssemblyAI's upload endpoint and is not stored by Manan AI. The application stores only a user-scoped job reference and, when completed, the normalized transcript. Files are limited to 250 MB.

```sh
curl -X POST http://localhost:3000/api/transcription/batch \
  -H 'Authorization: Bearer <clerk-session-token>' \
  -F 'audio=@recording.webm;type=audio/webm' \
  -F 'languageCodes=["bn","en"]' \
  -F 'keyterms=["Manan AI"]'

curl http://localhost:3000/api/transcription/batch/<job-id> \
  -H 'Authorization: Bearer <clerk-session-token>'
```

The status endpoint returns `queued`, `processing`, `failed`, or `completed`; `completed` includes `text`, word-level `segments`, `language`, `detectedLanguages`, and `quality`.

## Conversations

Create with a finalized transcript returned by `transcript:final` (or provide a `sessionId` for an audio session):

```sh
curl -X POST http://localhost:3000/api/conversations \
  -H 'Authorization: Bearer <clerk-session-token>' -H 'Content-Type: application/json' \
  -d '{"text":"Today we derive Ohm's law from the relation between voltage, current, and resistance.","language":"en","outputLanguage":"English","userTimezone":"Asia/Kolkata"}'
```

List, inspect, and correct the transcript:

```sh
curl http://localhost:3000/api/conversations -H 'Authorization: Bearer <clerk-session-token>'
curl http://localhost:3000/api/conversations/<conversation-id> -H 'Authorization: Bearer <clerk-session-token>'
curl -X PATCH http://localhost:3000/api/conversations/<conversation-id>/transcript \
  -H 'Authorization: Bearer <clerk-session-token>' -H 'Content-Type: application/json' \
  -d '{"text":"Corrected verbatim transcript"}'
curl http://localhost:3000/api/conversations/<conversation-id>/outputs -H 'Authorization: Bearer <clerk-session-token>'
```

Start a graph run. The POST claims an atomic per-conversation lock and returns `202 { runId, status }`; graph execution continues in the custom Node process if the client disconnects. If a run is already active, POST returns `409` with its `runId`. An optional `category` can override automatic classification on a new run. If classification pauses for a category choice, POST the same `runId` and selected category to resume:

```sh
curl -X POST http://localhost:3000/api/conversations/<conversation-id>/run \
  -H 'Authorization: Bearer <clerk-session-token>' -H 'Content-Type: application/json' -d '{}'
curl -X POST http://localhost:3000/api/conversations/<conversation-id>/run \
  -H 'Authorization: Bearer <clerk-session-token>' -H 'Content-Type: application/json' \
  -d '{"category":"classroom"}'
curl -X POST http://localhost:3000/api/conversations/<conversation-id>/run \
  -H 'Authorization: Bearer <clerk-session-token>' -H 'Content-Type: application/json' \
  -d '{"runId":"<run-id>","category":"classroom"}'
```

Attach to persisted events with GET. Set `Last-Event-ID` to the last event received to replay only later events. Events are assigned monotonically increasing IDs per run and retained in MongoDB `runEvents`.

```sh
curl -N 'http://localhost:3000/api/conversations/<conversation-id>/run/stream?runId=<run-id>' \
  -H 'Authorization: Bearer <clerk-session-token>' \
  -H 'Last-Event-ID: 12'
```

The stream closes after completion, failure, or `awaiting_category`. After resuming a category, attach to the same run again. Run execution is detached from this GET subscription; the browser can reconnect or navigate away without stopping the graph. The custom Node process must remain available for the run to continue.

### Agent outputs

`GET /api/conversations/<id>/outputs` returns a node-keyed collection for the conversation's active run, or its most recently completed run if none is active. It returns only the highest-attempt output for each node, while attempt history remains persisted. Each output includes `nodeId`, `title`, `markdown`, `structured?`, `flags`, `sources`, and `category?`. The structured contracts for classroom `flashcardGenAgent`, `mindmapGenAgent`, `flowchartGenAgent`, and `graphGenAgent` are validated by their agent schemas; the client validates these payloads again and falls back to `markdown` when a legacy or invalid structure is encountered. Flowchart and graph structures can carry `status: "skipped"` plus a reason when that output is not relevant.

## App Context

```sh
curl -X POST http://localhost:3000/api/appContext/search \
  -H 'Authorization: Bearer <clerk-session-token>' -H 'Content-Type: application/json' \
  -d '{"query":"What did we decide about the project?","topK":5}'
```

## Chat agent

The route streams `chat:token` events followed by `chat:sources`:

Each citation includes the source `conversationId`, App Context `outputId`, title, and optional `sourceNode`. The client uses `sourceNode` to open the matching output tab. Context items that do not reference a conversation ObjectId are not exposed as workspace citations.

```sh
curl -N -X POST http://localhost:3000/api/chatAgent \
  -H 'Authorization: Bearer <clerk-session-token>' -H 'Content-Type: application/json' \
  -d '{"message":"What did the doctor say about timing?","sessionId":"session-123"}'
```

Chat history is user-scoped and exposed separately from the streaming endpoint:

```sh
curl http://localhost:3000/api/chat/sessions -H 'Authorization: Bearer <clerk-session-token>'
curl http://localhost:3000/api/chat/sessions/<session-id>/messages -H 'Authorization: Bearer <clerk-session-token>'
```

## Today digest

`GET /api/digest?range=today|week&tz=<IANA timezone>` aggregates the authenticated user's latest accepted graph outputs and user-scoped tasks. `today` uses local midnight boundaries in the requested valid timezone, then the user's saved timezone, then UTC. `week` covers the seven 24-hour periods ending at request time. The response includes `range`, `timezone`, `generatedAt`, `decks`, `todoLists`, `lists`, and aggregate `counts`; item IDs are stable across refetches. Older runs and manager-rejected attempts are omitted.

```sh
curl 'http://localhost:3000/api/digest?range=today&tz=Asia%2FKolkata' \
  -H 'Authorization: Bearer <clerk-session-token>'
```

## Tasks and settings

Work Meeting tasks are scoped to the authenticated user. Filter by conversation with `GET /api/tasks?conversationId=...`; update task completion or details with `PATCH /api/tasks` and a `taskId` plus fields to change. User preferences are read/updated at `GET/PATCH /api/settings`; fields are `outputLanguage`, `timezone`, `spokenLanguages`, and `keyterms`.

```sh
curl 'http://localhost:3000/api/tasks?conversationId=<conversation-id>' \
  -H 'Authorization: Bearer <clerk-session-token>'
curl -X PATCH http://localhost:3000/api/tasks \
  -H 'Authorization: Bearer <clerk-session-token>' -H 'Content-Type: application/json' \
  -d '{"taskId":"<task-id>","completed":true}'
curl http://localhost:3000/api/settings -H 'Authorization: Bearer <clerk-session-token>'
curl -X PATCH http://localhost:3000/api/settings \
  -H 'Authorization: Bearer <clerk-session-token>' -H 'Content-Type: application/json' \
  -d '{"outputLanguage":"Hindi","timezone":"Asia/Kolkata","spokenLanguages":["hi","en"],"keyterms":["Manan AI"]}'
```

## Reminders and Calendar

`GET /api/calendar/status` returns `{ connected: boolean }` for the authenticated user. It checks only whether that user's credential record exists and never returns token material.

`GET /api/reminders?conversationId=<id>` filters the authenticated user's reminders to one Mongo ObjectId conversation. Omitting the parameter lists the user's reminders as before.

```sh
curl http://localhost:3000/api/reminders -H 'Authorization: Bearer <clerk-session-token>'
curl -X POST http://localhost:3000/api/reminders/<reminder-id>/undo -H 'Authorization: Bearer <clerk-session-token>'
curl http://localhost:3000/api/calendar/status -H 'Authorization: Bearer <clerk-session-token>'
curl http://localhost:3000/api/calendar/connect -H 'Authorization: Bearer <clerk-session-token>'
```

Open the returned calendar authorization URL. Google redirects to `/api/calendar/callback` after consent.
The callback flushes pending reminders and redirects back to the app origin that initiated the connection with `/reminders?calendar=connected` (or `?calendar=error` on failure). The reminder page removes the query parameter after showing the toast.

Undo a reminder by its database ID. If it already has a Google Calendar event, the service deletes that event and marks the reminder as `undone`:

```sh
curl -X POST http://localhost:3000/api/reminders/<reminder-id>/undo \
  -H 'Authorization: Bearer <clerk-session-token>'
```

## Errors

Errors use `{ "error": { "code": "...", "message": "..." } }`. Request bodies are validated by Zod. Keep credentials in environment variables; never send service secrets from a client.
