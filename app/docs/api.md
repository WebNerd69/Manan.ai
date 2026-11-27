# API

Except `/api/health` and the OAuth callback, routes require a Clerk session. Responses are JSON unless the route streams Server-Sent Events. Data is scoped by the authenticated Clerk user ID.

## Health

```sh
curl http://localhost:3000/api/health
```

## Transcription capabilities

`GET /api/transcription/capabilities` is authenticated and reports the configured streaming model, language codes, code-switching/keyterm support, batch models/languages, keyterm limits, and the minimum transcript word count. The UI uses this response to choose live or record-then-transcribe mode.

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

Start a graph run. The POST claims an atomic per-conversation lock and returns `202 { runId, status }`; graph execution continues in the custom Node process if the client disconnects. If a run is already active, POST returns `409` with its `runId`. If classification pauses for a category choice, POST the same `runId` and selected category to resume:

```sh
curl -X POST http://localhost:3000/api/conversations/<conversation-id>/run \
  -H 'Authorization: Bearer <clerk-session-token>' -H 'Content-Type: application/json' -d '{}'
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

## App Context

```sh
curl -X POST http://localhost:3000/api/appContext/search \
  -H 'Authorization: Bearer <clerk-session-token>' -H 'Content-Type: application/json' \
  -d '{"query":"What did we decide about the project?","topK":5}'
```

## Chat agent

The route streams `chat:token` events followed by `chat:sources`:

```sh
curl -N -X POST http://localhost:3000/api/chatAgent \
  -H 'Authorization: Bearer <clerk-session-token>' -H 'Content-Type: application/json' \
  -d '{"message":"What did the doctor say about timing?","sessionId":"session-123"}'
```

## Reminders and Calendar

```sh
curl http://localhost:3000/api/reminders -H 'Authorization: Bearer <clerk-session-token>'
curl -X POST http://localhost:3000/api/reminders/<reminder-id>/undo -H 'Authorization: Bearer <clerk-session-token>'
curl http://localhost:3000/api/calendar/connect -H 'Authorization: Bearer <clerk-session-token>'
```

Open the returned calendar authorization URL. Google redirects to `/api/calendar/callback` after consent.

## Errors

Errors use `{ "error": { "code": "...", "message": "..." } }`. Request bodies are validated by Zod. Keep credentials in environment variables; never send service secrets from a client.
