# Realtime and streaming events

Every event payload is defined with Zod in `types/events.ts`. Socket.IO uses namespace `/transcription`. All streaming events are user-authenticated.

## Socket.IO

| Event | Direction | Payload | Purpose |
| --- | --- | --- | --- |
| `session:start` | client → server | `{ sessionId, languageCodes?, keyterms? }` | Start or rejoin an audio session; optional validated language/keyterm hints |
| `session:ready` | server → client | `{ sessionId, message: { text, tone } }` | UI can show “Listening…” |
| `audio:chunk` | client → server | `{ sessionId, seq, audio }` | 16 kHz mono PCM S16LE bytes and monotonically increasing sequence |
| `audio:ack` | server → client | `{ sessionId, seq }` | AssemblyAI accepted this chunk for streaming |
| `session:resume` | client → server | `{ sessionId, lastSeq }` | Rejoin the live transcription session |
| `session:resumed` | server → client | `{ sessionId, lastSeq }` | Highest audio chunk accepted by the server |
| `transcript:partial` | server → client | `{ sessionId, seq, text, segments[], confidence?, lowConfidence, language? }` | Live transcript updates with word confidence and timestamps |
| `transcript:final` | server → client | `{ sessionId, text, segments[], language?, quality }` | Final transcript after stop |
| `transcription:error` | server → client | `{ code, message }` | Vendor/configuration failure |
| `transcription:warning` | server → client | `{ sessionId, code, message }` | A hint was ignored or live capability is unavailable |
| `graph:node-status` | server → client | `{ node, status, attempt }` | Graph node progress |
| `reminders:created` | server → client | `{ reminderId, title, status, undoToken? }` | Reminder confirmation |

The browser listener asks for microphone permission, captures through the AudioWorklet at `/audio-capture.worklet.js`, resamples to 16 kHz mono PCM S16LE, and sends 800-sample (50 ms) chunks over Socket.IO. `languageCodes` and `keyterms` are optional on `session:start`; the server validates/caps them, filters unsupported live language codes with a warning, and forwards supported hints to AssemblyAI Streaming v3. If AssemblyAI closes an upstream socket mid-recording, the server opens a new session, queues and forwards chunks in order, and offsets transcript turn IDs and word timestamps by the global audio position. `session:reconnecting` and `session:upstream-ready` let the UI show a short reconnecting state. The AssemblyAI API key remains on the server.

## Server-Sent Events

| Event | Payload | Purpose |
| --- | --- | --- |
| `classification:result` | `{ category, confidence, message }` | Report transcript classification |
| `classification:needs_category` | `{ candidates, confidence, message }` | Human choice required when confidence is low |
| `graph:node-status` | `{ node, status, attempt }` | Per-node progress |
| `run:completed` | `{ runId, status, outputs }` | Final run status |
| `chat:sources` | `{ sources: [{ conversationId, outputId, sourceNode?, title, section?, externalUrls[] }] }` | Only emitted when the agent used App Context retrieval; sources appear above the answer |
| `chat:token` | `{ token }` | Incremental Markdown response |
| `chat:title` | `{ title }` | First assistant reply's title; emitted once after atomic title lock |
| `chat:amendment` | `{ id, instruction, type, status }` | A chat-only instruction was appended; UI offers Undo |
| `chat:done` | `{ sessionId }` | Exchange was persisted |
| `error` | `{ error: { code, message } }` | Stream failure |
