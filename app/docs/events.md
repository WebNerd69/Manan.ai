# Realtime and streaming events

Every event payload is defined with Zod in `types/events.ts`. Socket.IO uses namespace `/transcription`. All streaming events are user-authenticated.

## Socket.IO

| Event | Direction | Payload | Purpose |
| --- | --- | --- | --- |
| `session:start` | client → server | `{ sessionId }` | Start or rejoin an audio session |
| `session:ready` | server → client | `{ sessionId, message: { text, tone } }` | UI can show “Listening…” |
| `audio:chunk` | client → server | `{ sessionId, seq, audio }` | 16 kHz mono PCM S16LE bytes and monotonically increasing sequence |
| `audio:ack` | server → client | `{ sessionId, seq }` | AssemblyAI accepted this chunk for streaming |
| `session:resume` | client → server | `{ sessionId, lastSeq }` | Rejoin the live transcription session |
| `session:resumed` | server → client | `{ sessionId, lastSeq }` | Highest audio chunk accepted by the server |
| `transcript:partial` | server → client | `{ sessionId, seq, text, segments[], confidence?, lowConfidence, language? }` | Live transcript updates with word confidence and timestamps |
| `transcript:final` | server → client | `{ sessionId, text, segments[], language?, quality }` | Final transcript after stop |
| `transcription:error` | server → client | `{ code, message }` | Vendor/configuration failure |
| `graph:node-status` | server → client | `{ node, status, attempt }` | Graph node progress |
| `reminders:created` | server → client | `{ reminderId, title, status, undoToken? }` | Reminder confirmation |

The browser listener asks for microphone permission, resamples captured audio to 16 kHz mono PCM, and sends 50 ms chunks over Socket.IO. The server relays binary chunks to AssemblyAI Streaming v3 and forwards partial and final turn transcripts. The AssemblyAI API key remains on the server.

## Server-Sent Events

| Event | Payload | Purpose |
| --- | --- | --- |
| `classification:result` | `{ category, confidence, message }` | Report transcript classification |
| `classification:needs_category` | `{ candidates, confidence, message }` | Human choice required when confidence is low |
| `graph:node-status` | `{ node, status, attempt }` | Per-node progress |
| `run:completed` | `{ runId, status, outputs }` | Final run status |
| `chat:token` | `{ token }` | Incremental chat response |
| `chat:sources` | `{ sources: [{ conversationId, outputId, title }] }` | Cite retrieved conversation output |
| `error` | `{ error: { code, message } }` | Stream failure |
