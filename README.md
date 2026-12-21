# Chalkwave AI Prototype

Real-time classroom webapp that listens to a teacher's voice (or typed fallback input) and generates topic-appropriate visuals—notes, LaTeX equations, Mermaid diagrams, Recharts data charts, interactive math function plots, timelines, comparison tables, sanitized SVG illustrations, code walkthroughs, quick comprehension polls, and optional Gemini AI illustrations—onto both the classroom **Smartboard (Host)** and every **Student Screen** via live room-code sharing.

## Quick Start

```Powershell
cd [save everything above in a folder and paste its location here]
copy .env.example .env.local   # Optional: add GEMINI_API_KEY for live Gemini AI
npm run start
```

Open [http://localhost:3000](http://localhost:3000).

- Without `GEMINI_API_KEY`, Chalkwave AI runs seamlessly in **Demo Mode** using a built-in Smart Demo Engine so you can test the entire live voice/prompt → visual → smartboard ink → student sync workflow immediately.
- With `GEMINI_API_KEY` set in `.env.local`, it uses the official **`@google/genai`** SDK (Interactions API) with **`gemini-3.8-flash`** (structured visuals) and **`gemini-3.1-flash-lite-image`** (on-demand illustrations).

## Scripts

- `npm run dev` — Starts Next.js + Socket.IO custom server (`server.ts`) bound to `0.0.0.0:3000` (reachable on local classroom Wi-Fi).
- `npm run build` — Production Next.js build.
- `npm run start` — Starts production Next.js + Socket.IO server.
- `npm run typecheck` — TypeScript check (`tsc --noEmit`).
- `npm run test` — Runs Vitest unit tests (schemas, SVG sanitizer, safe math plotter, voice trigger engine, room store).
