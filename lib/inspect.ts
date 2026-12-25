import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { run } from "./exec";

export function validatePath(p: string): string {
  if (typeof p !== "string") throw new Error("Enter an absolute folder path.");
  const cleaned = p.trim().replace(/^["']|["']$/g, "").trim();
  if (!cleaned || !path.isAbsolute(cleaned)) throw new Error("Enter an absolute folder path.");
  const abs = path.resolve(cleaned);
  if (!fs.existsSync(abs) || !fs.statSync(abs).isDirectory()) throw new Error("Folder does not exist.");
  if (abs === path.parse(abs).root || abs === os.homedir()) throw new Error("Pick a project folder, not a drive root or home folder.");
  return abs;
}

const quiet = () => {};
const norm = (s: string) => path.resolve(s).toLowerCase();

export async function gitInfo(dir: string) {
  const top = (await run("git", ["rev-parse", "--show-toplevel"], dir, quiet)).out.trim();
  const isRepo = !!top && norm(top) === norm(dir); // a parent folder's repo does not count
  if (!isRepo) return { isRepo: false, branch: "", remote: "", dirty: 0 };
  const g = async (a: string[]) => (await run("git", a, dir, quiet)).out.trim();
  const dirty = (await g(["status", "--porcelain"])).split("\n").filter(Boolean).length;
  const rem = await run("git", ["remote", "get-url", "origin"], dir, quiet);
  return { isRepo, branch: await g(["branch", "--show-current"]), remote: rem.ok ? rem.out.trim() : "", dirty };
}

export async function inspectProject(dir: string) {
  const has = (f: string) => fs.existsSync(path.join(dir, f));
  let pkg: any = null;
  try { if (has("package.json")) pkg = JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8")); }
  catch { throw new Error("package.json is not valid JSON."); }
  const deps = { ...pkg?.dependencies, ...pkg?.devDependencies } as Record<string, string>;
  const d = (n: string) => n in deps;
  const framework = d("next") ? "Next.js" : d("vite") ? (d("react") ? "Vite + React" : "Vite") : d("express") ? "Express"
    : d("react") ? "React" : pkg ? "Node.js" : has("requirements.txt") || has("pyproject.toml") ? "Python" : has("index.html") ? "Static HTML" : "Unknown";
  const language = has("tsconfig.json") || d("typescript") ? "TypeScript" : framework === "Python" ? "Python" : "JavaScript";
  const pm = has("pnpm-lock.yaml") ? "pnpm" : has("yarn.lock") ? "yarn" : has("bun.lockb") ? "bun" : "npm";
  return {
    name: pkg?.name || path.basename(dir), path: dir, framework, language, pm,
    scripts: (pkg?.scripts ?? {}) as Record<string, string>,
    envFiles: fs.readdirSync(dir).filter((f) => f.startsWith(".env")),
    hasNodeModules: has("node_modules"),
    git: await gitInfo(dir),
    tokens: { github: !!process.env.GITHUB_TOKEN, vercel: !!process.env.VERCEL_TOKEN, freeAI: true, gemini: !!process.env.GEMINI_API_KEY, groq: !!process.env.GROQ_API_KEY, openai: !!process.env.OPENAI_API_KEY }, // booleans only, never values
  };
}
