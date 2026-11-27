# API

Except `/api/health` and the OAuth callback, routes require a Clerk session. Responses are JSON unless the route streams Server-Sent Events. Data is scoped by the authenticated Clerk user ID.

## Health

```sh
curl http://localhost:3000/api/health
```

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

Start a graph run. The response is SSE; `x-run-id` identifies a run. If classification pauses for a category choice, POST the same `runId` and selected category to resume:

```sh
curl -N -X POST http://localhost:3000/api/conversations/<conversation-id>/run \
  -H 'Authorization: Bearer <clerk-session-token>' -H 'Content-Type: application/json' -d '{}'
curl -N -X POST http://localhost:3000/api/conversations/<conversation-id>/run \
  -H 'Authorization: Bearer <clerk-session-token>' -H 'Content-Type: application/json' \
  -d '{"runId":"<run-id>","category":"classroom"}'
```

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
