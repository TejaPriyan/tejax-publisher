import { validatePath } from "@/lib/inspect";
import { patch } from "@/lib/store";
export const runtime = "nodejs"; export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  try {
    const b = await req.json(), dir = validatePath(b.path);
    patch(dir, { content: b.content, approval: { linkedin: !!b.approval?.linkedin, instagram: !!b.approval?.instagram } });
    return Response.json({ ok: true });
  } catch (e: any) { return Response.json({ error: e.message }, { status: 400 }); }
}
