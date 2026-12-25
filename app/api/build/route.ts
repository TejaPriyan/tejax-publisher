import fs from "node:fs";
import path from "node:path";
import { ndjson, run } from "@/lib/exec";
import { inspectProject, validatePath } from "@/lib/inspect";
export const runtime = "nodejs"; export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  const body = await req.json();
  return ndjson(async (emit) => {
    const dir = validatePath(body.path), dry = !!body.dryRun;
    const log = (line: string) => emit({ type: "log", line });
    const step = (name: string, status: string) => emit({ type: "step", name, status });
    const info = await inspectProject(dir);
    if (!fs.existsSync(path.join(dir, "package.json"))) { log(`${info.framework}: no Node build step, nothing to run.`); return emit({ type: "done", ok: true }); }
    const s = info.scripts, pm = info.pm;
    // Allowlist: only install / lint / test / build, run through the project's own package manager.
    const plan: [string, string[] | null][] = [
      ["install", info.hasNodeModules ? null : ["install"]],
      ["lint", s.lint ? ["run", "lint"] : null],
      ["test", s.test && !/no test specified/.test(s.test) ? ["run", "test"] : null],
      ["build", s.build ? ["run", "build"] : null],
    ];
    for (const [name, args] of plan) {
      if (!args) { step(name, "skip"); continue; }
      step(name, "run");
      if (dry) { log(`[dry-run] would run ${pm} ${args.join(" ")}`); step(name, "ok"); continue; }
      log(`$ ${pm} ${args.join(" ")}`);
      const r = await run(pm, args, dir, log, { env: { CI: "true" } });
      step(name, r.ok ? "ok" : "fail");
      if (!r.ok) { log(`✗ ${name} failed (exit ${r.code}). Fix the error above and run again.`); return emit({ type: "done", ok: false }); }
    }
    emit({ type: "done", ok: true });
  });
}
