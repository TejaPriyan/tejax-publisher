import fs from "node:fs";
import path from "node:path";
import { run, Emit } from "./exec";
import { gitInfo } from "./inspect";

const gh = (t: string, p: string, init: RequestInit = {}) =>
  fetch("https://api.github.com" + p, { ...init, headers: { Authorization: `Bearer ${t}`, Accept: "application/vnd.github+json", "Content-Type": "application/json", "User-Agent": "tejax-publisher" } });

export async function githubStep(dir: string, o: { repo: string; priv: boolean; dry: boolean }, emit: Emit, step: (n: string, s: string) => void) {
  const token = process.env.GITHUB_TOKEN;
  const q = (a: string[]) => run("git", a, dir, () => {});
  const git = async (a: string[]) => { emit("$ git " + a[0]); if (!(await run("git", a, dir, emit)).ok) throw new Error(`git ${a[0]} failed. See log above.`); };

  step("auth", "run");
  if (!token) throw new Error("GITHUB_TOKEN is not set. Add it to .env.local and restart TEJAX.");
  if (!/^[A-Za-z0-9._-]{1,100}$/.test(o.repo)) throw new Error("Invalid repository name.");
  const u = await gh(token, "/user");
  if (!u.ok) throw new Error(`GitHub authentication failed (HTTP ${u.status}). Reconnect with a valid token.`);
  const login: string = (await u.json()).login;
  emit(`Authenticated as ${login}`); step("auth", "ok");

  const g = await gitInfo(dir);
  step("repo", "run");
  let remote = g.remote;
  if (remote) {
    if (!/github\.com[:/]/.test(remote)) throw new Error(`Existing remote is not on GitHub: ${remote}`);
    emit(`Using existing remote ${remote}`);
  } else {
    if ((await gh(token, `/repos/${login}/${o.repo}`)).ok) throw new Error(`${login}/${o.repo} already exists. Choose another name; TEJAX never overwrites repositories.`);
    if (o.dry) emit(`[dry-run] would create ${o.priv ? "private" : "public"} repo ${login}/${o.repo}`);
    else {
      const c = await gh(token, "/user/repos", { method: "POST", body: JSON.stringify({ name: o.repo, private: o.priv }) });
      if (!c.ok) throw new Error(`Repository creation failed (HTTP ${c.status}): ${(await c.text()).slice(0, 300)}`);
      emit(`Created ${login}/${o.repo}`);
    }
    remote = `https://github.com/${login}/${o.repo}.git`;
  }
  step("repo", "ok");
  const url = remote.replace(/\.git$/, "");

  step("commit", "run");
  if (o.dry) {
    emit(`[dry-run] would ${g.isRepo ? "" : "git init, "}verify secrets are ignored, commit ${g.dirty || "all"} change(s) and push`);
    step("commit", "ok"); step("push", "skip");
    return { url, dry: true };
  }
  if (!g.isRepo) await git(["init", "-b", "main"]);
  for (const f of [".env", ".env.local", ".env.production", "node_modules"])
    if (fs.existsSync(path.join(dir, f)) && !(await q(["check-ignore", "-q", f])).ok)
      throw new Error(`${f} is not in .gitignore. Refusing to push. Add it to .gitignore and retry.`);
  await git(["add", "-A"]);
  if ((await q(["status", "--porcelain"])).out.trim()) await git(["commit", "-m", "Update via TEJAX Autonomous Publisher"]);
  else emit("Nothing new to commit");
  step("commit", "ok");

  if (!g.remote) await git(["remote", "add", "origin", remote]);
  const branch = (await q(["branch", "--show-current"])).out.trim();
  if (!branch) throw new Error("Detached HEAD. Check out a branch first.");
  step("push", "run");
  emit(`$ git push -u origin ${branch}`);
  const auth = Buffer.from(`x-access-token:${token}`).toString("base64"); // sent as a header, never stored in the remote URL
  const p = await run("git", ["-c", `http.extraheader=Authorization: basic ${auth}`, "push", "-u", "origin", branch], dir, emit);
  if (!p.ok) throw new Error("git push failed. See log above.");
  step("push", "ok");
  return { url };
}
