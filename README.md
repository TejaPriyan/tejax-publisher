# TEJAX Autonomous Publisher (Phases 1–2)

Local-first command center. **Implemented:** folder selection, project detection, build/validate (install, lint, test, build), terminal log, GitHub repo creation + commit + push, dry run.
**Not yet built:** Vercel, AI content, images, LinkedIn, Instagram, agent/NL commands (Phases 3–8).

## Run
```bash
npm install
cp .env.example .env.local   # then set GITHUB_TOKEN
npm run dev                  # http://127.0.0.1:3000
```

## GitHub token
Classic PAT with `repo` scope, or a fine-grained token with Administration + Contents (read/write). Stored only in `.env.local`; never shown in UI/logs and never passed to project build processes. No passwords are ever requested.

## Safety behaviour
- Server only answers same-origin requests from localhost (blocks other websites from driving your machine).
- Only `install`, `lint`, `test`, `build` run, via the project's own package manager; 10-minute timeout, 2 MB output cap.
- Push is refused if `.env*` or `node_modules` aren't git-ignored. Existing repos are never overwritten or deleted.
- Token is sent as an HTTP header for the push, not stored in the remote URL.
- Dry run is on by default; real pushes ask for confirmation.

## Phases 3–4
**Vercel:** set `VERCEL_TOKEN` (personal account). TEJAX links/creates the project, runs `vercel deploy --prod` via `npx vercel@latest`, then checks the live URL. It refuses to reuse an existing Vercel project name unless the folder is already linked.
**AI content:** set `OPENAI_API_KEY` and/or `GEMINI_API_KEY` (override models with `OPENAI_MODEL` / `GEMINI_MODEL`). Only package metadata and a README excerpt are sent. Drafts are saved in `data/projects.json` and must be approved per platform; editing a draft clears its approval. Nothing is published to social media yet.
