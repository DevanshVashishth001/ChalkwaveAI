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





## PICTURES & VIDEO [Teacher's POV]
<img width="1920" height="1080" alt="Chalkwave AI — Real-Time Voice-to-Visual Classroom - Google Chrome 21-12-2026 15_52_00" src="https://github.com/user-attachments/assets/b8a74d5b-dadc-4d9b-82b4-10f8d65c3c67" />

## In Video
https://github.com/user-attachments/assets/884562d5-3e42-40e1-94de-fd87690af423

## [Student's POV]
<img width="1920" height="1080" alt="New tab - Google Chrome 21-12-2026 15_58_48" src="https://github.com/user-attachments/assets/923e71c0-b1e1-4148-9fa7-17f886b986fa" />
