import { inspectProject, validatePath } from "@/lib/inspect";
import { readAll } from "@/lib/store";
export const runtime = "nodejs"; export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  try { const dir = validatePath((await req.json()).path); return Response.json({ ...(await inspectProject(dir)), saved: readAll()[dir] ?? null }); }
  catch (e: any) { return Response.json({ error: e.message }, { status: 400 }); }
}
