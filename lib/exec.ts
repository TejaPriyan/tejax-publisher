import { spawn } from "node:child_process";

export type Emit = (line: string) => void;
const PMS = ["npm", "pnpm", "yarn", "bun", "npx"];

export function mask(s: string): string {
  let t = s.replace(/\x1b\[[0-9;]*[A-Za-z]/g, "");
  for (const k of [process.env.GITHUB_TOKEN, process.env.VERCEL_TOKEN, process.env.OPENAI_API_KEY, process.env.GEMINI_API_KEY]) {
    if (!k) continue;
    t = t.split(k).join("***").split(Buffer.from("x-access-token:" + k).toString("base64")).join("***");
  }
  return t;
}

// Child processes never inherit TEJAX credentials.
const cleanEnv = () => Object.fromEntries(Object.entries(process.env).filter(([k]) => !/TOKEN|API_KEY|SECRET/i.test(k)));

/** Safe subprocess: args array (no shell string), timeout, output cap, masked + streamed output. */
export function run(cmd: string, args: string[], cwd: string, emit: Emit, o: { timeoutMs?: number; maxBytes?: number; env?: Record<string, string> } = {}) {
  return new Promise<{ ok: boolean; code: number | null; out: string }>((resolve) => {
    const p = spawn(cmd, args, { cwd, env: { ...cleanEnv(), ...o.env } as NodeJS.ProcessEnv, windowsHide: true, shell: process.platform === "win32" && PMS.includes(cmd) });
    let out = "", bytes = 0;
    const max = o.maxBytes ?? 2_000_000;
    const timer = setTimeout(() => { emit("⚠ Timed out, stopping process"); p.kill(); }, o.timeoutMs ?? 600_000);
    const onData = (d: Buffer) => {
      bytes += d.length;
      if (bytes > max) return;
      const s = mask(d.toString());
      out += s;
      s.split(/\r?\n/).filter(Boolean).forEach(emit);
    };
    p.stdout.on("data", onData);
    p.stderr.on("data", onData);
    p.on("error", (e) => { clearTimeout(timer); emit("✗ " + e.message); resolve({ ok: false, code: null, out }); });
    p.on("close", (code) => { clearTimeout(timer); resolve({ ok: code === 0, code, out }); });
  });
}

export function ndjson(fn: (emit: (e: object) => void) => Promise<void>) {
  const enc = new TextEncoder();
  return new Response(new ReadableStream({
    async start(c) {
      const emit = (e: object) => c.enqueue(enc.encode(JSON.stringify(e) + "\n"));
      try { await fn(emit); } catch (e: any) { emit({ type: "error", message: mask(String(e?.message ?? e)) }); emit({ type: "done", ok: false }); }
      c.close();
    },
  }), { headers: { "Content-Type": "application/x-ndjson", "Cache-Control": "no-store" } });
}
