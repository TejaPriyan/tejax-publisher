import fs from "node:fs";
import path from "node:path";
import { run, Emit } from "./exec";

const api = (t: string, p: string) => fetch("https://api.vercel.com" + p, { headers: { Authorization: `Bearer ${t}` } });

export async function vercelStep(dir: string, o: { name: string; dry: boolean }, emit: Emit, step: (n: string, s: string) => void) {
  const token = process.env.VERCEL_TOKEN;
  step("auth", "run");
  if (!/^[a-z0-9][a-z0-9._-]{0,99}$/.test(o.name) || o.name.includes("---")) throw new Error("Invalid Vercel project name. Use lowercase letters, digits, '.', '_' or '-'.");
  if (!token) throw new Error("VERCEL_TOKEN is not set. Create one at vercel.com/account/tokens and add it to .env.local.");
  const who = await api(token, "/v2/user");
  if (!who.ok) throw new Error(`Vercel authentication failed (HTTP ${who.status}). Create a new token and update .env.local.`);
  emit(`Authenticated as ${(await who.json()).user?.username ?? "Vercel user"}`); step("auth", "ok");

  const env = { VERCEL_TOKEN: token }; // the only place the token is handed to a child process
  const cli = ["--yes", "vercel@latest"];
  step("link", "run");
  if (fs.existsSync(path.join(dir, ".vercel", "project.json"))) emit("Project already linked");
  else {
    if ((await api(token, `/v9/projects/${o.name}`)).ok)
      throw new Error(`A Vercel project named "${o.name}" already exists. Choose another name, or run "vercel link" in the folder to reuse it on purpose.`);
    if (o.dry) emit(`[dry-run] would create and link Vercel project "${o.name}"`);
    else {
      emit("$ vercel link");
      if (!(await run("npx", [...cli, "link", "--yes", "--project", o.name], dir, emit, { env })).ok) throw new Error("Vercel link failed. See log above.");
    }
  }
  step("link", "ok");

  step("deploy", "run");
  if (o.dry) { emit("[dry-run] would run: vercel deploy --prod"); step("deploy", "ok"); step("verify", "skip"); return { url: "", dry: true }; }
  emit("$ vercel deploy --prod");
  const d = await run("npx", [...cli, "deploy", "--prod", "--yes"], dir, emit, { env, timeoutMs: 900_000 });
  if (!d.ok) throw new Error("Vercel deployment failed. See the build log above.");
  const urls = d.out.match(/https:\/\/[a-z0-9.-]+\.vercel\.app/gi);
  if (!urls) throw new Error("Deployment finished but Vercel returned no URL.");
  const url = urls[urls.length - 1];
  step("deploy", "ok");

  step("verify", "run");
  let status = 0;
  for (let i = 0; i < 5 && status !== 200; i++) {
    try { status = (await fetch(url, { redirect: "follow" })).status; } catch { status = 0; }
    if (status !== 200) await new Promise((r) => setTimeout(r, 3000));
  }
  emit(`HTTP ${status || "no response"} from ${url}`);
  if (status === 401 || status === 403) emit("⚠ Live but protected by Vercel Authentication. Disable it if the site should be public.");
  else if (status !== 200) { step("verify", "fail"); throw new Error(`Deployed, but ${url} returned ${status || "no response"}.`); }
  step("verify", "ok");
  return { url };
}
