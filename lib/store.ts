import fs from "node:fs";
import path from "node:path";

// Local project memory: repo URL, live URL, generated content, approval state. Never contains credentials.
const FILE = path.join(process.cwd(), "data", "projects.json");
type Rec = Record<string, any>;
export const readAll = (): Record<string, Rec> => { try { return JSON.parse(fs.readFileSync(FILE, "utf8")); } catch { return {}; } };
export function patch(key: string, data: Rec) {
  const all = readAll();
  all[key] = { ...all[key], ...data, updatedAt: new Date().toISOString() };
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(all, null, 2));
  return all[key];
}
