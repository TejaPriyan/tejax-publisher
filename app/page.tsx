"use client";
import { useEffect, useRef, useState } from "react";

type Info = { name: string; path: string; framework: string; language: string; pm: string; scripts: Record<string, string>; envFiles: string[];
  git: { isRepo: boolean; branch: string; remote: string; dirty: number }; tokens: Record<string, boolean>; saved: any };
const ts = () => new Date().toLocaleTimeString("en-GB");
const slug = (s: string) => s.replace(/^@.*\//, "").replace(/[^A-Za-z0-9._-]/g, "-").toLowerCase();

export default function Home() {
  const [path, setPath] = useState("");
  const [info, setInfo] = useState<Info | null>(null);
  const [logs, setLogs] = useState<string[]>(["Waiting for project..."]);
  const [steps, setSteps] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [dry, setDry] = useState(true);
  const [repo, setRepo] = useState("");
  const [vis, setVis] = useState("private");
  const [url, setUrl] = useState("");
  const [isDryResult, setIsDryResult] = useState(false);
  const [provider, setProvider] = useState("pollinations");
  const [content, setContent] = useState<any>(null);
  const [approval, setApproval] = useState({ linkedin: false, instagram: false });
  const [live, setLive] = useState("");
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView(); }, [logs]);
  const log = (l: string) => setLogs((p) => [...p.slice(-800), `[${ts()}] ${l}`]);

  async function post(u: string, body: object) {
    const r = await fetch(u, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return r;
  }
  async function analyze(p = path) {
    const clean = p.trim().replace(/^["']|["']$/g, "").trim();
    if (!clean) return log("✗ Please enter an absolute project folder path.");
    setPath(clean);
    const r = await post("/api/inspect", { path: clean });
    const j = await r.json();
    if (j.error) { setInfo(null); return log("✗ " + j.error); }
    setInfo(j); setRepo((x) => x || slug(j.name)); setLive(j.saved?.liveUrl ?? ""); setContent(j.saved?.content ?? null); setApproval(j.saved?.approval ?? { linkedin: false, instagram: false });
    log(`Project detected: ${j.name}`); log(`Framework: ${j.framework} · ${j.language} · ${j.pm}`);
  }
  async function pick() {
    log("Opening folder selection dialog (check your taskbar if behind windows)...");
    const j = await (await post("/api/pick", {})).json();
    if (j.error) return log(j.error);
    setPath(j.path); analyze(j.path);
  }
  async function stream(u: string, body: object) {
    setBusy(true); setSteps({}); setUrl(""); setIsDryResult(false);
    try {
      const r = await post(u, body);
      const rd = r.body!.getReader(), dec = new TextDecoder();
      let buf = "";
      for (;;) {
        const { done, value } = await rd.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const parts = buf.split("\n"); buf = parts.pop()!;
        for (const l of parts) {
          const e = JSON.parse(l);
          if (e.type === "log") log(e.line);
          else if (e.type === "step") setSteps((s) => ({ ...s, [e.name]: e.status }));
          else if (e.type === "error") log("✗ " + e.message);
          else if (e.type === "done") { log(e.ok ? "✓ Finished" : "✗ Stopped"); if (e.data?.url) { setUrl(e.data.url); setIsDryResult(!!e.data?.dry); } }
        }
      }
    } catch (e: any) { log("✗ " + e.message); }
    setBusy(false); analyze();
  }
  async function generate() {
    setBusy(true); log(`Generating promotional content with ${provider}`);
    const j = await (await post("/api/content", { path, provider })).json();
    setBusy(false);
    if (j.error) return log("✗ " + j.error);
    setContent(j.content); setApproval({ linkedin: false, instagram: false }); log("✓ Draft saved. Review it before approving.");
  }
  async function save(a = approval) {
    setApproval(a);
    const j = await (await post("/api/project", { path, content, approval: a })).json();
    log(j.error ? "✗ " + j.error : "✓ Draft saved");
  }
  const deploy = () => {
    if (!dry && !confirm(`Deploy ${info?.name} to Vercel production as "${repo.toLowerCase()}"?`)) return;
    stream("/api/vercel", { path, name: repo.toLowerCase(), dryRun: dry });
  };
  const push = () => {
    if (!dry && !confirm(`Push ${info?.name} to GitHub as a ${vis} repository "${repo}"?`)) return;
    stream("/api/github", { path, repo, visibility: vis, dryRun: dry });
  };
  const ready = !!info && !busy;

  return (
    <main>
      <h1>TEJAX</h1>
      <div className="sub">AUTONOMOUS PUBLISHER</div>
      <section className="panel">
        <h2>PROJECT</h2>
        <div className="row" style={{ marginTop: 0 }}>
          <button className="ghost" onClick={pick} disabled={busy}>Select project folder</button>
          <input type="text" aria-label="Project folder path" placeholder="C:\Projects\MyApp" value={path} onChange={(e) => setPath(e.target.value.replace(/^["']|["']$/g, "").trim())} />
          <button onClick={() => analyze()} disabled={!path || busy}>Analyze project</button>
        </div>
      </section>

      <div className="grid">
        <section className="panel">
          <h2>PROJECT STATUS</h2>
          {info ? (
            <div className="kv">
              <span>Name</span><span>{info.name}</span>
              <span>Framework</span><span>{info.framework}</span>
              <span>Language</span><span>{info.language}</span>
              <span>Package manager</span><span>{info.pm}</span>
              <span>Scripts</span><span>{["lint", "test", "build"].filter((s) => info.scripts[s]).join(", ") || "none"}</span>
              <span>Git</span><span>{info.git.isRepo ? `${info.git.branch || "detached"} · ${info.git.dirty} uncommitted` : "Not a repository"}</span>
              <span>GitHub</span><span>{info.git.remote || "Not connected"}</span>
              <span>Credentials</span><span>{Object.entries(info.tokens).map(([k, v]) => `${k} ${v ? "✓" : "✗"}`).join("  ")}</span>
              <span>Live URL</span><span>{live || "Not deployed"}</span>
            </div>
          ) : <span className="note">Select a folder, then analyze it. Nothing is executed until you choose an action.</span>}
        </section>

        <section className="panel">
          <h2>AUTOMATION</h2>
          <label className="row" style={{ marginTop: 0 }}><input type="checkbox" checked={dry} onChange={(e) => setDry(e.target.checked)} /> Dry run (show what would happen, change nothing)</label>
          <div className="row">
            <button disabled={!ready} onClick={() => stream("/api/build", { path, dryRun: dry })}>Build &amp; validate</button>
          </div>
          <div className="row">
            <input type="text" aria-label="Repository name" value={repo} onChange={(e) => setRepo(e.target.value)} placeholder="repository-name" />
            <select aria-label="Visibility" value={vis} onChange={(e) => setVis(e.target.value)} style={{ padding: 10, borderRadius: 10, background: "#0b0d14", color: "inherit", border: "1px solid #232838" }}>
              <option value="private">Private</option><option value="public">Public</option>
            </select>
            <button disabled={!ready || !repo} onClick={push}>Push to GitHub</button>
          </div>
          <div className="row">
            <button disabled={!ready || !repo} onClick={deploy}>Deploy to Vercel</button>
            <select aria-label="AI provider" value={provider} onChange={(e) => setProvider(e.target.value)} style={{ padding: 10, borderRadius: 10, background: "#0b0d14", color: "inherit", border: "1px solid #232838" }}>
              <option value="pollinations">Free AI (No Key Needed)</option>
              <option value="gemini">Google Gemini (Free Key)</option>
              <option value="groq">Groq Llama 3 (Free Key)</option>
              <option value="ollama">Ollama (Local / Offline)</option>
              <option value="openai">OpenAI (Paid Key)</option>
            </select>
            <button disabled={!ready} onClick={generate}>Generate content</button>
          </div>
          {Object.keys(steps).length > 0 && <div style={{ marginTop: 12 }}>{Object.entries(steps).map(([k, v]) =>
            <div className="step" key={k}><span className={`dot ${v}`} />{k}</div>)}</div>}
          {url && (
            <div style={{ marginTop: 14, padding: "10px 14px", background: isDryResult ? "rgba(234,179,8,0.08)" : "rgba(52,211,153,0.1)", border: `1px solid ${isDryResult ? "#ca8a04" : "#34d399"}`, borderRadius: 10 }}>
              {isDryResult ? (
                <div>
                  <div style={{ color: "#facc15", fontWeight: 600 }}>[Dry Run Preview] Target: {url}</div>
                  <div className="note" style={{ marginTop: 4, color: "#cbd5e1" }}>
                    <b>Nothing was created on GitHub yet.</b> To create the repository and push your code for real, <b>uncheck &quot;Dry run&quot;</b> above and click <b>Push to GitHub</b> again.
                  </div>
                </div>
              ) : (
                <div>
                  <div style={{ color: "#34d399", fontWeight: 600 }}>✓ Published to GitHub:</div>
                  <div style={{ marginTop: 4 }}><a href={url} target="_blank" rel="noreferrer" style={{ color: "#38bdf8", fontWeight: 600 }}>{url}</a></div>
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {content && (
        <section className="panel" style={{ marginTop: 16 }}>
          <h2>REVIEW: DRAFT, NOT PUBLISHED</h2>
          <p><b>{content.title}</b><br /><span className="note">{content.oneLiner}</span></p>
          {(["linkedin", "instagram"] as const).map((k) => {
            const f = k === "linkedin" ? "body" : "caption";
            return (
              <div key={k} style={{ marginBottom: 14 }}>
                <div className="note">{k === "linkedin" ? "LinkedIn" : "Instagram"}</div>
                <textarea aria-label={`${k} text`} rows={8} value={content[k][f]}
                  onChange={(e) => { setContent({ ...content, [k]: { ...content[k], [f]: e.target.value } }); setApproval({ ...approval, [k]: false }); }} />
                <div className="note">{(content[k].hashtags ?? []).map((h: string) => (h.startsWith("#") ? h : "#" + h)).join(" ")}</div>
                <div className="row"><button className="ghost" onClick={() => save({ ...approval, [k]: true })}>{approval[k] ? "Approved ✓" : `Approve ${k === "linkedin" ? "LinkedIn" : "Instagram"}`}</button></div>
              </div>
            );
          })}
          <div className="row">
            <button className="ghost" onClick={() => save()}>Save edits</button>
            <button disabled title="Needs the LinkedIn and Instagram phases">Publish</button>
            <span className="note">Publishing isn't connected yet. Nothing is posted.</span>
          </div>
          <p className="note">Image prompt: {content.imagePrompt}</p>
        </section>
      )}

      <section className="panel" style={{ marginTop: 16 }}>
        <h2>ACTIVITY</h2>
        <div className="term" role="log">{logs.map((l, i) => <div key={i} className={l.includes("✗") ? "err" : ""}>{l}</div>)}<div ref={end} /></div>
      </section>
    </main>
  );
}
