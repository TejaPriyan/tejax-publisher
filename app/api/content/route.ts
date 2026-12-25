import { generateContent, projectContext } from "@/lib/ai";
import { mask } from "@/lib/exec";
import { validatePath } from "@/lib/inspect";
import { patch, readAll } from "@/lib/store";
export const runtime = "nodejs"; export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  try {
    const b = await req.json();
    const dir = validatePath(b.path), saved = readAll()[dir] ?? {};
    const content = await generateContent(b.provider || "pollinations", projectContext(dir, { liveUrl: saved.liveUrl, repoUrl: saved.repoUrl }));
    patch(dir, { content, approval: { linkedin: false, instagram: false } }); // every new draft needs fresh approval
    return Response.json({ content });
  } catch (e: any) { return Response.json({ error: mask(String(e.message)) }, { status: 400 }); }
}
