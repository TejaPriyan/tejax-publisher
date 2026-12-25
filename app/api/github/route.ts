import { ndjson } from "@/lib/exec";
import { githubStep } from "@/lib/github";
import { validatePath } from "@/lib/inspect";
import { patch } from "@/lib/store";
export const runtime = "nodejs"; export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  const b = await req.json();
  return ndjson(async (emit) => {
    const dir = validatePath(b.path);
    const data = await githubStep(dir, { repo: String(b.repo), priv: b.visibility !== "public", dry: !!b.dryRun },
      (line) => emit({ type: "log", line }), (name, status) => emit({ type: "step", name, status }));
    if (!data.dry) patch(dir, { repoUrl: data.url, lastPush: new Date().toISOString() });
    emit({ type: "done", ok: true, data });
  });
}
