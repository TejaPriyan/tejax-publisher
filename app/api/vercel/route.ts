import { ndjson } from "@/lib/exec";
import { patch } from "@/lib/store";
import { validatePath } from "@/lib/inspect";
import { vercelStep } from "@/lib/vercel";
export const runtime = "nodejs"; export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  const b = await req.json();
  return ndjson(async (emit) => {
    const dir = validatePath(b.path);
    const data = await vercelStep(dir, { name: String(b.name), dry: !!b.dryRun }, (line) => emit({ type: "log", line }), (name, status) => emit({ type: "step", name, status }));
    if (!data.dry) patch(dir, { liveUrl: data.url, vercelProject: b.name, lastDeploy: new Date().toISOString() });
    emit({ type: "done", ok: true, data });
  });
}
