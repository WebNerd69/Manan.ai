# Manan AI

[![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/) [![Next.js](https://img.shields.io/badge/Next.js-000000?logo=nextdotjs&logoColor=white)](https://nextjs.org/) [![MongoDB](https://img.shields.io/badge/MongoDB-47A248?logo=mongodb&logoColor=white)](https://www.mongodb.com/) [![LangGraph](https://img.shields.io/badge/LangGraph-1C3C3C)](https://langchain-ai.github.io/langgraphjs/)

Manan AI is an AI-assisted meeting and collaboration platform. It combines real-time transcription, conversational workflows, meeting analysis, document and repository context, calendar integrations, and agent-based task automation in a Next.js application.

## Features

- Real-time meeting transcription through AssemblyAI and Socket.IO
- LangGraph/LangChain conversation workflows
- Google Gemini-powered meeting analysis and agent responses
- Authentication and route protection with Clerk
- Persistent meeting, chat, graph, and memory data in MongoDB
- Redis-backed LangGraph checkpointing and agent memory
- Google Calendar integration and reminders
- Tavily-powered research
- Meeting agent modes for classroom, brainstorming, and work meetings
- Interactive graphs, repository views, configuration screens, and documentation

## Tech Stack

| Area | Technology |
| --- | --- |
| Framework | Next.js 16, React 19 |
| Language | TypeScript |
| Styling | Tailwind CSS, Radix UI |
| AI orchestration | LangChain, LangGraph, Google Gemini |
| Transcription | AssemblyAI |
| Authentication | Clerk |
| Database | MongoDB |
| Memory/checkpoints | Redis via LangGraph adapters |
| Real-time | Socket.IO |
| Data fetching | TanStack Query |
| Testing | Vitest, Testing Library, jsdom |

## Getting Started

### Prerequisites

- Node.js 20.9 or newer
- npm
- MongoDB
- Service credentials for Clerk, Google Gemini, AssemblyAI, Redis, and any optional integrations

### Installation

```bash
npm install
cp .env.example .env.local
```

Fill in the required values in `.env.local`. At minimum, configure authentication, AI, database, transcription, and Redis variables relevant to the features you plan to use.

Start MongoDB locally or provide a hosted `MONGODB_URI`, then run:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

For a persistent server or production build:

```bash
npm run build
npm start
```

## Environment Variables

The repository includes a complete template in [`.env.example`](.env.example). Important groups include:

- `GEMINI_API_KEY` and Gemini model configuration
- `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, and Clerk JWT settings
- `MONGODB_URI` and `MONGODB_DATABASE`
- Redis Iris memory and LangCache settings
- `ASSEMBLYAI_API_KEY` for live transcription
- Google OAuth credentials and redirect URI
- `TAVILY_API_KEY` for research
- `TOKEN_ENCRYPTION_KEY` for encrypted integration credentials

Never commit `.env.local` or real API credentials.

### Clerk phone sign-in

To let users sign in or register with a phone number, enable **Sign-in with phone** and **Sign-up with phone** in the Clerk Dashboard under **User & authentication → Phone**. Choose the phone verification method you want users to use (for example, SMS code). Then check the **SMS → Settings** country allowlist and enable the countries your users' numbers belong to; Clerk rejects OTP requests for countries that are disabled. The sign-in and sign-up pages use Clerk's prebuilt components, which show the enabled methods automatically.

## ***add your ip address in next.config.ts - allowedDevOrigins: ["192.168.122.182",] <--- here***

## Available Scripts

```bash
npm run dev                 # Start the development server
npm run build               # Create a production build
npm start                   # Start the application/server
npm run typecheck           # Run TypeScript checks
npm test                    # Run Vitest tests
npm run run:graph -- classroom  # Run a graph fixture
npm run generate:agents     # Generate agent scaffolding
```

The graph script accepts `classroom`, `workMeeting`, `brainstorming`, and `dayToDay` fixtures.

## Project Structure

```text
app/                  Next.js routes, APIs, services, server code, and workflows
src/components/       Shared React components
src/hooks/            Client hooks
src/lib/              Shared libraries and utilities
src/providers/        Application providers
src/styles/           Global and component styles
src/types/            Shared TypeScript types
public/               Public static assets
app/docs/             API and architecture documentation
app/tests/            Test fixtures and application tests
```

## Architecture

Manan AI separates browser interactions, Next.js API routes, workflow orchestration, and persistent services:

1. Clerk authenticates users and protects application routes.
2. Socket.IO streams meeting audio or transcript events to the server.
3. AssemblyAI performs live speech transcription.
4. LangGraph executes meeting-specific agent workflows.
5. Gemini generates responses and structured analysis.
6. MongoDB stores application data while Redis supports graph checkpoints and memory.
7. Optional integrations provide calendar reminders and web research.

Documentation:

- [API documentation](app/docs/api.md)
- [System architecture](app/docs/architecture.md)
- [Codebase architecture](app/docs/codebase-architecture.md)
- [Codebase guide](app/docs/codebase-guide.md)
- [Frontend guide](app/docs/frontend.md)
- [Event model](app/docs/events.md)
- [Open questions](app/docs/open-questions.md)

## Testing and Checks

```bash
npm run typecheck
npm test
npm run build
```

For a workflow-level smoke test with configured credentials:

```bash
npm run run:graph -- classroom
```

## Live Microphone Capture

The browser listener streams 16 kHz PCM audio chunks through the authenticated Socket.IO connection. AssemblyAI credentials remain on the server, while the client only opens a protected socket and sends audio data.

## Contributing

1. Fork the repository.
2. Create a feature branch: `git checkout -b feature/my-change`
3. Make and test your changes.
4. Run type checks and tests before opening a pull request.

## License

No license is currently specified for this repository. All rights are reserved unless the repository owner provides a license in the future.
