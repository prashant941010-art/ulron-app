"use client";
import { useCallback, useEffect, useRef, useState } from "react";

type Msg = { role: "user" | "model"; text: string; event?: { title: string; start: string; end: string; link: string } | null };
type Check = { name: string; status: "ok" | "off" | "error"; detail: string };
type Mode = "idle" | "listening" | "thinking" | "speaking";

const LS = { pass: "ultron.pass", msgs: "ultron.msgs", mem: "ultron.memory", voice: "ultron.voice", lang: "ultron.lang" };
const load = <T,>(k: string, d: T): T => { try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : d; } catch { return d; } };
const save = (k: string, v: unknown) => localStorage.setItem(k, JSON.stringify(v));

// Browser speech recognition (Chrome / Android / Safari). Typed loosely because it is not in the TS DOM lib everywhere.
type SR = { lang: string; interimResults: boolean; continuous: boolean; start(): void; stop(): void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null; onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null };
const getSR = (): (new () => SR) | null => {
  const w = window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
};

export default function Ultron() {
  const [pass, setPass] = useState(() => load(LS.pass, ""));
  const [passInput, setPassInput] = useState("");
  const [msgs, setMsgs] = useState<Msg[]>(() => load(LS.msgs, []));
  const [memory, setMemory] = useState<string[]>(() => load(LS.mem, []));
  const [voiceOn, setVoiceOn] = useState(() => load(LS.voice, true));
  const [lang, setLang] = useState(() => load(LS.lang, "en-IN"));
  const [mode, setMode] = useState<Mode>("idle");
  const [input, setInput] = useState("");
  const [partial, setPartial] = useState("");
  const [panel, setPanel] = useState<"" | "settings">("");
  const [checks, setChecks] = useState<Check[] | null>(null);
  const [error, setError] = useState("");
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const recRef = useRef<SR | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => { save(LS.msgs, msgs.slice(-30)); endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [msgs]);
  useEffect(() => { save(LS.mem, memory); }, [memory]);

  const api = useCallback(async (path: string, body: unknown) => {
    const r = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json", "x-ultron-passcode": pass }, body: JSON.stringify(body) });
    if (r.status === 401) { localStorage.removeItem(LS.pass); setPass(""); throw new Error("Galat passcode, dobara daalo."); }
    return r;
  }, [pass]);

  // ---- speaking: ElevenLabs first, phone voice as fallback
  const speakFallback = (text: string) => new Promise<void>((res) => {
    if (!("speechSynthesis" in window)) return res();
    const u = new SpeechSynthesisUtterance(text);
    const vs = speechSynthesis.getVoices();
    u.voice = vs.find((v) => v.lang === "hi-IN") || vs.find((v) => v.lang === "en-IN") || null;
    u.lang = u.voice?.lang || "hi-IN"; u.rate = 1.02;
    // safety: some phones never fire onend, so stop waiting after a while
    const guard = setTimeout(() => res(), Math.min(60000, 4000 + text.length * 90));
    u.onend = () => { clearTimeout(guard); res(); }; u.onerror = () => { clearTimeout(guard); res(); };
    speechSynthesis.cancel(); speechSynthesis.speak(u);
  });
  const speak = async (text: string) => {
    if (!voiceOn || !text) return;
    setMode("speaking");
    try {
      const r = await api("/api/tts", { text });
      if (!r.ok) throw new Error("tts");
      const url = URL.createObjectURL(await r.blob());
      const a = audioRef.current!; a.src = url;
      await new Promise<void>((res, rej) => { a.onended = () => res(); a.onerror = () => rej(new Error("audio")); a.play().catch(rej); });
      URL.revokeObjectURL(url);
    } catch {
      await speakFallback(text);
    } finally { setMode("idle"); }
  };

  // ---- talking to the brain
  const send = async (text: string, path = "/api/chat") => {
    const t = text.trim();
    if ((!t && path === "/api/chat") || mode === "thinking") return;
    setError(""); setInput(""); setPartial("");
    const history = msgs.slice(-10).map(({ role, text }) => ({ role, text }));
    if (path === "/api/chat") setMsgs((m) => [...m, { role: "user", text: t }]);
    else setMsgs((m) => [...m, { role: "user", text: "☀️ Morning briefing" }]);
    setMode("thinking");
    // unlock audio on iOS inside the user gesture
    try { audioRef.current!.src = "data:audio/mp3;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjU4Ljc2LjEwMAAAAAAAAAAAAAAA"; audioRef.current!.play().catch(() => {}); } catch {}
    try {
      const r = await api(path, { message: t, history, memory });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || `Error ${r.status}`);
      setMsgs((m) => [...m, { role: "model", text: j.reply, event: j.event }]);
      if (j.remember) setMemory((mem) => (mem.includes(j.remember) ? mem : [...mem, j.remember].slice(-50)));
      setMode("idle");
      await speak(j.reply);
    } catch (e) {
      setError(String((e as Error).message)); setMode("idle");
    }
  };

  // ---- listening
  const listen = () => {
    if (mode === "listening") { recRef.current?.stop(); return; }
    if (mode === "speaking") { speechSynthesis?.cancel(); audioRef.current?.pause(); setMode("idle"); return; }
    const SRc = getSR();
    if (!SRc) { setError("Is browser mein mic typing support nahi hai. Chrome use karo ya neeche type karo."); return; }
    speechSynthesis?.cancel(); audioRef.current?.pause();
    const rec = new SRc(); recRef.current = rec;
    rec.lang = lang; rec.interimResults = true; rec.continuous = false;
    let finalText = "";
    rec.onresult = (e) => {
      let txt = "";
      for (let i = 0; i < e.results.length; i++) { txt += e.results[i][0].transcript; if (e.results[i].isFinal) finalText = txt; }
      setPartial(txt);
    };
    rec.onerror = (e) => { if (e.error !== "no-speech" && e.error !== "aborted") setError("Mic error: " + e.error + (e.error === "not-allowed" ? " (browser mein mic permission allow karo)" : "")); };
    rec.onend = () => { setMode("idle"); const t = finalText || ""; if (t.trim()) send(t); else setPartial(""); };
    setError(""); setMode("listening"); rec.start();
  };

  const runChecks = async () => {
    setChecks(null); setError("");
    try { const r = await api("/api/health", {}); const j = await r.json(); if (!r.ok) throw new Error(j.error); setChecks(j.checks); }
    catch (e) { setError(String((e as Error).message)); }
  };

  if (!pass) return (
    <main className="gate">
      <div className="orb idle" />
      <h1>ULTRON</h1>
      <p>Apna passcode daalo (jo aapne <code>ULTRON_PASSCODE</code> mein set kiya).</p>
      <form onSubmit={async (e) => {
        e.preventDefault(); if (!passInput) return; setError("");
        try {
          const r = await fetch("/api/unlock", { method: "POST", headers: { "x-ultron-passcode": passInput } });
          const j = await r.json().catch(() => ({}));
          if (!r.ok) { setError(j.error || `Error ${r.status}`); return; }
          save(LS.pass, passInput); setPass(passInput);
        } catch { setError("Server se connect nahi hua. Internet check karo."); }
      }}>
        <input type="password" value={passInput} onChange={(e) => setPassInput(e.target.value)} placeholder="Passcode" autoFocus />
        <button type="submit">Start</button>
      </form>
      {error && <div className="error">{error}</div>}
    </main>
  );

  const status = { idle: "Tap karo aur bolo", listening: "Sun raha hoon… (rokne ke liye tap)", thinking: "Soch raha hoon…", speaking: "Bol raha hoon… (rokne ke liye tap)" }[mode];

  return (
    <main className="app">
      <audio ref={audioRef} playsInline />
      <header>
        <div className="brand"><span className="dot" /> ULTRON</div>
        <button className="ghost" onClick={() => setPanel(panel ? "" : "settings")} aria-label="Settings">⚙︎</button>
      </header>

      {panel === "settings" && (
        <section className="panel">
          <h2>Settings</h2>
          <label className="row"><span>Voice reply</span><input type="checkbox" checked={voiceOn} onChange={(e) => { setVoiceOn(e.target.checked); save(LS.voice, e.target.checked); }} /></label>
          <label className="row"><span>Mic language</span>
            <select value={lang} onChange={(e) => { setLang(e.target.value); save(LS.lang, e.target.value); }}>
              <option value="en-IN">Hinglish (English-India)</option>
              <option value="hi-IN">हिंदी (Hindi)</option>
              <option value="en-US">English (US)</option>
            </select>
          </label>
          <button onClick={runChecks}>🔍 Setup check</button>
          {checks && <ul className="checks">{checks.map((c) => <li key={c.name} className={c.status}><b>{c.status === "ok" ? "✅" : c.status === "off" ? "⚪" : "❌"} {c.name}</b><span>{c.detail}</span></li>)}</ul>}
          <h3>Memory ({memory.length})</h3>
          {memory.length === 0 && <p className="muted">Bolo &quot;yaad rakhna ki…&quot; aur Ultron yaad rakhega.</p>}
          <ul className="mem">{memory.map((m, i) => <li key={i}>{m}<button className="ghost" onClick={() => setMemory(memory.filter((_, k) => k !== i))}>✕</button></li>)}</ul>
          <div className="btns">
            <button className="ghost" onClick={() => setMsgs([])}>Chat clear</button>
            <button className="ghost" onClick={() => { localStorage.removeItem(LS.pass); setPass(""); }}>Lock</button>
          </div>
        </section>
      )}

      <section className="chat">
        {msgs.length === 0 && (
          <div className="hello">
            <p>Kuch aise try karo:</p>
            {["Kal ka plan kya hai?", "Mere YouTube channel ka update do", "Kal 4 baje client meeting add karo", "Yaad rakhna ki main roz 7 baje gym jaata hoon"].map((s) => <button key={s} className="chip" onClick={() => send(s)}>{s}</button>)}
          </div>
        )}
        {msgs.map((m, i) => (
          <div key={i} className={`msg ${m.role}`}>
            <p>{m.text}</p>
            {m.event && <a className="event" href={m.event.link} target="_blank" rel="noreferrer">📅 Add to Calendar: <b>{m.event.title}</b><small>{m.event.start.replace("T", " ")}</small></a>}
          </div>
        ))}
        {partial && <div className="msg user partial"><p>{partial}</p></div>}
        <div ref={endRef} />
      </section>

      {error && <div className="error" onClick={() => setError("")}>{error}</div>}

      <footer>
        <div className={`orb ${mode}`} onClick={listen} role="button" aria-label="Mic" />
        <div className="status">{status}</div>
        <button className="brief" onClick={() => send("", "/api/briefing")} disabled={mode === "thinking"}>☀️ Morning briefing</button>
        <form className="type" onSubmit={(e) => { e.preventDefault(); send(input); }}>
          <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Ya yahan type karo…" />
          <button type="submit" disabled={!input.trim() || mode === "thinking"}>➤</button>
        </form>
      </footer>
    </main>
  );
}
