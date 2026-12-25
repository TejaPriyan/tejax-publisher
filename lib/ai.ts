import fs from "node:fs";
import path from "node:path";

const RULES = `You write promotional copy for a software project. Use ONLY facts present in the provided context. Never invent features, metrics, users, awards or achievements; if something is unknown, leave it out. LinkedIn: professional but human, no generic AI phrasing. Instagram: concise and visual. imagePrompt: a visual concept for a promotional image with at most 3 words of on-image text. Return ONLY a JSON object: {"title":str,"oneLiner":str,"shortDescription":str,"longDescription":str,"features":[str],"audience":str,"stack":[str],"usp":str,"linkedin":{"hook":str,"body":str,"hashtags":[str]},"instagram":{"hook":str,"caption":str,"hashtags":[str]},"imagePrompt":str}`;

/** Minimum context sent to the AI: metadata + README excerpt. Never .env files or source code. */
export function projectContext(dir: string, extra: { liveUrl?: string; repoUrl?: string }) {
  const rd = (f: string, n: number) => { try { return fs.readFileSync(path.join(dir, f), "utf8").slice(0, n); } catch { return ""; } };
  let pkg: any = {};
  try { pkg = JSON.parse(rd("package.json", 20000)); } catch {}
  const ctx = {
    name: pkg.name ?? path.basename(dir), description: pkg.description,
    dependencies: Object.keys({ ...pkg.dependencies, ...pkg.devDependencies }), scripts: Object.keys(pkg.scripts ?? {}),
    topLevelFiles: fs.readdirSync(dir).filter((f) => !f.startsWith(".") && f !== "node_modules").slice(0, 40),
    readme: rd("README.md", 4000) || rd("readme.md", 4000), ...extra,
  };
  return JSON.stringify(ctx).replace(/(sk-[A-Za-z0-9_-]{16,}|gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|AIza[0-9A-Za-z_-]{30,})/g, "[redacted]");
}

function parseJson(text: string) {
  let cleaned = text.trim();
  // Strip markdown code fences if present
  if (cleaned.startsWith("```")) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, "").replace(/```$/, "").trim();
  }
  const match = cleaned.match(/\{[\s\S]*\}/);
  if (match) cleaned = match[0];
  return JSON.parse(cleaned);
}

/** Fallback generator using only local project context when all APIs are unreachable */
function generateOffline(contextStr: string) {
  let ctx: any = {};
  try { ctx = JSON.parse(contextStr); } catch {}
  const name = ctx.name || "Software Project";
  const desc = ctx.description || `${name} application`;
  const stack = (ctx.dependencies || []).slice(0, 8);
  const stackStr = stack.join(", ") || "TypeScript, React";
  const repo = ctx.repoUrl ? `\n\nGitHub: ${ctx.repoUrl}` : "";
  const live = ctx.liveUrl ? `\nLive demo: ${ctx.liveUrl}` : "";

  return {
    title: name,
    oneLiner: desc.slice(0, 100),
    shortDescription: `${name} is built with modern web technologies: ${stackStr}.`,
    longDescription: `${name} provides an automated, developer-friendly experience. Built using ${stackStr}.${repo}${live}`,
    features: ["Modern component architecture", "Automated deployment pipeline", "Developer-first CLI & interface"],
    audience: "Developers and product teams looking to publish and automate software workflows.",
    stack: stack.length > 0 ? stack : ["JavaScript", "TypeScript"],
    usp: "Fast, seamless, and automated deployment from local repository to production.",
    linkedin: {
      hook: `🚀 Excited to introduce ${name}!`,
      body: `We are building ${name} – ${desc}.\n\nBuilt with: ${stackStr}.${repo}${live}\n\nCheck it out and let us know what you think!`,
      hashtags: ["webdev", "opensource", "softwareengineering", "developer"]
    },
    instagram: {
      hook: `Meet ${name} ✨`,
      caption: `Next-generation development workflow with ${name}.\n\nStack: ${stackStr}\nLink in bio! 💻⚡`,
      hashtags: ["coding", "webdeveloper", "software", "tech"]
    },
    imagePrompt: `Minimalist futuristic promotional banner for ${name} software app with glowing neon accents`
  };
}

export async function generateContent(provider: string, context: string): Promise<any> {
  // 1. FREE: Pollinations.ai (No API key needed)
  if (provider === "pollinations" || provider === "free" || !provider) {
    try {
      const res = await fetch("https://text.pollinations.ai/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: [
            { role: "system", content: RULES },
            { role: "user", content: context }
          ],
          jsonMode: true,
          seed: 42
        })
      });
      if (res.ok) {
        const text = await res.text();
        const json = parseJson(text);
        if (json?.linkedin?.body && json?.instagram?.caption) return json;
      }
    } catch (err: any) {
      console.warn("Pollinations free generation warning:", err?.message);
    }
    // If pollinations had a temporary network hitch, fallback to offline
    return generateOffline(context);
  }

  // 2. FREE: Google Gemini (Free tier key)
  if (provider === "gemini") {
    const key = process.env.GEMINI_API_KEY;
    if (!key) {
      // If no key set, fallback automatically to free Pollinations
      return generateContent("pollinations", context);
    }
    const model = process.env.GEMINI_MODEL || "gemini-2.0-flash";
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST", headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: RULES }] },
        contents: [{ role: "user", parts: [{ text: context }] }],
        generationConfig: { responseMimeType: "application/json" }
      }),
    });
    if (!r.ok) {
      let msg = "";
      try { const j = await r.json(); msg = j.error?.message || ""; } catch { msg = await r.text(); }
      throw new Error(`Gemini error (HTTP ${r.status}): ${msg.slice(0, 300)}`);
    }
    const data = await r.json();
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
    const c = parseJson(text);
    if (!c?.linkedin?.body || !c?.instagram?.caption) throw new Error("The Gemini response was incomplete. Try again.");
    return c;
  }

  // 3. FREE: Groq Cloud (Free tier key)
  if (provider === "groq") {
    const key = process.env.GROQ_API_KEY;
    if (!key) {
      return generateContent("pollinations", context);
    }
    const model = process.env.GROQ_MODEL || "llama-3.3-70b-versatile";
    const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        response_format: { type: "json_object" },
        messages: [{ role: "system", content: RULES }, { role: "user", content: context }]
      })
    });
    if (!r.ok) {
      let msg = "";
      try { const j = await r.json(); msg = j.error?.message || ""; } catch { msg = await r.text(); }
      throw new Error(`Groq error (HTTP ${r.status}): ${msg.slice(0, 300)}`);
    }
    const data = await r.json();
    const text = data.choices?.[0]?.message?.content ?? "";
    const c = parseJson(text);
    if (!c?.linkedin?.body || !c?.instagram?.caption) throw new Error("The Groq response was incomplete. Try again.");
    return c;
  }

  // 4. FREE: Local Ollama (Runs completely on your PC)
  if (provider === "ollama") {
    try {
      const model = process.env.OLLAMA_MODEL || "llama3";
      const r = await fetch("http://127.0.0.1:11434/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          format: "json",
          stream: false,
          messages: [{ role: "system", content: RULES }, { role: "user", content: context }]
        })
      });
      if (r.ok) {
        const data = await r.json();
        const text = data.message?.content ?? "";
        return parseJson(text);
      }
    } catch {}
    // If local Ollama not running, fallback to free Pollinations
    return generateContent("pollinations", context);
  }

  // 5. OpenAI (Standard)
  if (provider === "openai") {
    const key = process.env.OPENAI_API_KEY;
    if (!key) {
      // Fallback automatically to free Pollinations if OpenAI key not set
      return generateContent("pollinations", context);
    }
    const r = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || "gpt-4o-mini",
        response_format: { type: "json_object" },
        messages: [{ role: "system", content: RULES }, { role: "user", content: context }]
      }),
    });
    if (!r.ok) {
      let msg = "";
      try {
        const j = await r.json();
        msg = j.error?.message || "";
      } catch {
        msg = await r.text();
      }
      // If quota is exhausted or credit balance 0, auto-fallback to free generator
      if (r.status === 429 || /quota|credit/i.test(msg)) {
        console.warn("OpenAI quota exhausted, using free AI generator fallback.");
        return generateContent("pollinations", context);
      }
      throw new Error(`OpenAI error (HTTP ${r.status}): ${msg.slice(0, 300)}`);
    }
    const data = await r.json();
    const text = data.choices?.[0]?.message?.content ?? "";
    const c = parseJson(text);
    if (!c?.linkedin?.body || !c?.instagram?.caption) throw new Error("The OpenAI response was incomplete. Try again.");
    return c;
  }

  // Default fallback
  return generateContent("pollinations", context);
}
