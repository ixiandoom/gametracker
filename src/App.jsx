import { useState, useEffect, useRef } from "react";

// ── CONSTANTS ─────────────────────────────────────────────────────────────────
const STAGES = ["Taste", "Feel", "Playing", "Beater", "Completed"];
const STAGE_SESSIONS = { Taste: 4, Feel: 6 };
const STAGE_DESC = {
  Taste: "4 sessions to decide",
  Feel: "6 sessions to explore",
  Playing: "In-game goals",
  Beater: "Commit to finish",
  Completed: "Roll Credits achieved",
};
const STAGE_COLOR = {
  Taste: "#008080", Feel: "#000080", Playing: "#800080",
  Beater: "#800000", Completed: "#008000",
};
const DEFAULT_PLATFORMS = ["PC", "Steam Deck", "Xbox Series X", "PlayStation 5", "Nintendo Switch 2"];
const STORAGE_KEY = "gametracker-ege-v1";

// ── THEME ─────────────────────────────────────────────────────────────────────
const W = {
  gray: "#c0c0c0", dark: "#808080", darker: "#404040",
  white: "#ffffff", black: "#000000", blue: "#000080", blueText: "#ffffff",
};
const S = {
  btn: { fontFamily: "'Courier New', monospace", fontSize: 11, background: W.gray, color: W.black, border: "2px solid", borderColor: `${W.white} ${W.darker} ${W.darker} ${W.white}`, padding: "2px 8px", cursor: "pointer" },
  btnSm: { fontFamily: "'Courier New', monospace", fontSize: 10, background: W.gray, color: W.black, border: "2px solid", borderColor: `${W.white} ${W.darker} ${W.darker} ${W.white}`, padding: "1px 6px", cursor: "pointer" },
  panel: { background: W.gray, border: "2px solid", borderColor: `${W.white} ${W.darker} ${W.darker} ${W.white}`, padding: 0, marginBottom: 8 },
  inset: { background: W.white, border: "2px solid", borderColor: `${W.darker} ${W.white} ${W.white} ${W.darker}`, padding: 6 },
  inp: { fontFamily: "'Courier New', monospace", fontSize: 11, background: W.white, color: W.black, border: "2px solid", borderColor: `${W.darker} ${W.white} ${W.white} ${W.darker}`, padding: "2px 4px", outline: "none" },
};

// ── DEFAULT DATA ──────────────────────────────────────────────────────────────
const defaultGames = [
  { id: 1, title: "Baldur's Gate 3", platform: "PC", stage: "Playing", sessions: 14, goals: [{ id: 1, text: "Finish Act 1", done: true }, { id: 2, text: "Reach Baldur's Gate", done: false }] },
  { id: 2, title: "Celeste", platform: "PC", stage: "Taste", sessions: 2, goals: [] },
  { id: 3, title: "Hollow Knight", platform: "PC", stage: "Beater", sessions: 22, goals: [{ id: 1, text: "Defeat the Hollow Knight", done: false, isRollCredits: true }] },
];

// ── PURE HELPERS ──────────────────────────────────────────────────────────────
const calcPoints = (games, history) => {
  let pts = history.length;
  games.forEach(g => {
    (g.goals || []).forEach(go => { if (go.done && !go.isRollCredits) pts++; });
    if (g.stage === "Completed") pts += 10;
  });
  return pts;
};
const calcSpent = log => log.reduce((a, t) => a + (t.pointsSpent || 0), 0);
const calcRefunded = log => log.reduce((a, t) => a + (t.refundedPoints || 0), 0);
const prizePointCost = p => p.dollarCost && parseFloat(p.dollarCost) > 0 ? Math.ceil(parseFloat(p.dollarCost)) : (p.customPoints || 0);
const toDateStr = ts => { const d = new Date(ts); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`; };
const toTimeStr = ts => { const d = new Date(ts); return `${String(d.getHours()).padStart(2,"0")}:${String(d.getMinutes()).padStart(2,"0")}`; };
const downloadFile = (content, filename, mime) => {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click();
  setTimeout(() => { document.body.removeChild(a); URL.revokeObjectURL(url); }, 200);
};

// ── AUDIO ─────────────────────────────────────────────────────────────────────
const playJingle = () => {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    [[523.25,0,.15],[659.25,.18,.15],[783.99,.36,.15],[1046.5,.54,.25],[783.99,.82,.12],[1046.5,.96,.35]].forEach(([freq,start,dur]) => {
      const osc = ctx.createOscillator(), gain = ctx.createGain();
      osc.connect(gain); gain.connect(ctx.destination);
      osc.type = "square";
      osc.frequency.setValueAtTime(freq, ctx.currentTime + start);
      gain.gain.setValueAtTime(0.18, ctx.currentTime + start);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + start + dur);
      osc.start(ctx.currentTime + start);
      osc.stop(ctx.currentTime + start + dur + 0.05);
    });
  } catch {}
};

// ── CONFETTI ──────────────────────────────────────────────────────────────────
function Confetti({ active, onDone }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!active || !ref.current) return;
    const canvas = ref.current, ctx = canvas.getContext("2d");
    canvas.width = canvas.offsetWidth; canvas.height = canvas.offsetHeight;
    const pieces = Array.from({ length: 60 }, () => ({
      x: Math.random() * canvas.width, y: -10,
      vx: (Math.random() - 0.5) * 4, vy: Math.random() * 3 + 2,
      color: ["#FFD700","#90ee90","#00BFFF","#FF69B4","#FFA500","#c0c0c0"][Math.floor(Math.random() * 6)],
      size: Math.random() * 8 + 4, rot: Math.random() * 360, vrot: (Math.random() - 0.5) * 8,
    }));
    let frame;
    const tick = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      pieces.forEach(p => { p.x += p.vx; p.y += p.vy; p.rot += p.vrot; p.vy += 0.05; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot * Math.PI / 180); ctx.fillStyle = p.color; ctx.fillRect(-p.size/2, -p.size/2, p.size, p.size * 0.6); ctx.restore(); });
      if (pieces.every(p => p.y > canvas.height)) { onDone(); return; }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [active]);
  if (!active) return null;
  return <canvas ref={ref} style={{ position: "fixed", inset: 0, width: "100%", height: "100%", pointerEvents: "none", zIndex: 9999 }} />;
}

// ── SHARED COMPONENTS ─────────────────────────────────────────────────────────
function TitleBar({ title, color, right }) {
  return (
    <div style={{ background: color || W.blue, color: W.blueText, fontFamily: "'Courier New', monospace", fontWeight: "bold", fontSize: 11, padding: "2px 6px", display: "flex", alignItems: "center", justifyContent: "space-between", userSelect: "none" }}>
      <span><span style={{ fontSize: 10, marginRight: 4 }}>■</span>{title}</span>
      {right && <span style={{ fontSize: 10, fontWeight: "normal" }}>{right}</span>}
    </div>
  );
}

function ProgressBar({ val, max, color }) {
  const pct = Math.min(100, Math.round((val / max) * 100));
  return (
    <div style={{ ...S.inset, padding: 2, height: 12, position: "relative" }}>
      <div style={{ width: `${pct}%`, height: "100%", background: color || W.blue }} />
      <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 9, fontFamily: "'Courier New', monospace", color: pct > 50 ? W.white : W.black }}>{val}/{max}</div>
    </div>
  );
}

function PlatformSelect({ value, platforms, onChange, onAdd, style }) {
  const [adding, setAdding] = useState(false);
  const [newP, setNewP] = useState("");
  const submit = () => { const t = newP.trim(); if (t && !platforms.includes(t)) onAdd(t); if (t) onChange(t); setAdding(false); setNewP(""); };
  if (adding) return (
    <div style={{ display: "flex", gap: 3, alignItems: "center" }}>
      <input autoFocus style={{ ...S.inp, fontSize: 10, padding: "1px 4px", width: 130 }} value={newP} placeholder="Platform name..." onChange={e => setNewP(e.target.value)} onKeyDown={e => { if (e.key === "Enter") submit(); if (e.key === "Escape") { setAdding(false); setNewP(""); } }} />
      <button style={S.btnSm} onClick={submit}>OK</button>
      <button style={S.btnSm} onClick={() => { setAdding(false); setNewP(""); }}>✕</button>
    </div>
  );
  return <select value={value || platforms[0]} onChange={e => e.target.value === "__add__" ? setAdding(true) : onChange(e.target.value)} style={{ ...S.inp, ...style }}>{platforms.map(p => <option key={p} value={p}>{p}</option>)}<option value="__add__">+ Add platform...</option></select>;
}

function MenuDropdown({ label, children, open, onToggle }) {
  const ref = useRef(null);
  useEffect(() => {
    const h = e => { if (ref.current && !ref.current.contains(e.target)) onToggle(false); };
    if (open) document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [open]);
  return (
    <div ref={ref} style={{ position: "relative" }}>
      <span style={{ cursor: "pointer", textDecoration: "underline", padding: "0 4px", background: open ? W.blue : "transparent", color: open ? W.white : W.black, fontFamily: "'Courier New', monospace", fontSize: 11 }} onClick={() => onToggle(!open)}>{label}</span>
      {open && <div style={{ position: "absolute", top: "100%", left: 0, background: W.gray, border: "2px solid", borderColor: `${W.white} ${W.darker} ${W.darker} ${W.white}`, zIndex: 500, minWidth: 230, boxShadow: "2px 2px 0 #000" }}>{children}</div>}
    </div>
  );
}
function MenuItem({ onClick, children, dimmed }) {
  const [hover, setHover] = useState(false);
  return <div onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)} onClick={onClick} style={{ padding: "3px 16px", fontFamily: "'Courier New', monospace", fontSize: 11, cursor: dimmed ? "default" : "pointer", background: hover && !dimmed ? W.blue : "transparent", color: dimmed ? W.dark : hover ? W.white : W.black, whiteSpace: "nowrap" }}>{children}</div>;
}
function MenuDivider() { return <div style={{ borderTop: `1px solid ${W.darker}`, borderBottom: `1px solid ${W.white}`, margin: "2px 0" }} />; }

function ConfirmBtn({ label, onConfirm, danger }) {
  const [ask, setAsk] = useState(false);
  if (!ask) return <button style={{ ...S.btnSm, color: danger ? "#800000" : undefined }} onClick={() => setAsk(true)}>{label}</button>;
  return <span style={{ display: "flex", gap: 2 }}><button style={{ ...S.btnSm, background: "#ffcccc", color: "#800000", fontWeight: "bold" }} onClick={() => { onConfirm(); setAsk(false); }}>DEL?</button><button style={S.btnSm} onClick={() => setAsk(false)}>NO</button></span>;
}

// ── TIMER MODAL ───────────────────────────────────────────────────────────────
function TimerModal({ game, onClose, onLogSession }) {
  const [running, setRunning] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [jinglePlayed, setJinglePlayed] = useState(false);
  const TOTAL = 1800, ref = useRef(null);
  useEffect(() => {
    if (running) ref.current = setInterval(() => setElapsed(e => e >= TOTAL - 1 ? (clearInterval(ref.current), setRunning(false), TOTAL) : e + 1), 1000);
    else clearInterval(ref.current);
    return () => clearInterval(ref.current);
  }, [running]);
  useEffect(() => { if (elapsed >= TOTAL && !jinglePlayed) { playJingle(); setJinglePlayed(true); } }, [elapsed, jinglePlayed]);
  const rem = TOTAL - elapsed, mm = String(Math.floor(rem/60)).padStart(2,"0"), ss = String(rem%60).padStart(2,"0");
  const done = elapsed >= TOTAL, pct = Math.round((elapsed / TOTAL) * 100);
  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000 }}>
      <div style={{ ...S.panel, width: 280 }}>
        <TitleBar title={`TIMER — ${game.title}`} />
        <div style={{ padding: 12 }}>
          <div style={{ ...S.inset, textAlign: "center", padding: "16px 0", marginBottom: 8 }}>
            <div style={{ fontFamily: "'Courier New', monospace", fontSize: 36, fontWeight: "bold", letterSpacing: 4, color: done ? "#008000" : W.darker }}>{done ? "00:00" : `${mm}:${ss}`}</div>
            <div style={{ fontSize: 10, fontFamily: "'Courier New', monospace", color: W.dark }}>{done ? "SESSION COMPLETE! +1 PT" : "30:00 SESSION"}</div>
          </div>
          <ProgressBar val={elapsed} max={TOTAL} color={done ? "#008000" : W.blue} />
          <div style={{ fontSize: 9, fontFamily: "'Courier New', monospace", color: W.dark, textAlign: "right", marginBottom: 8 }}>{pct}%</div>
          <div style={{ display: "flex", gap: 4, marginBottom: 8 }}>
            {!done && <button style={S.btn} onClick={() => setRunning(r => !r)}>{running ? "⏸ PAUSE" : elapsed === 0 ? "▶ START" : "▶ RESUME"}</button>}
            <button style={S.btn} onClick={() => { setElapsed(0); setRunning(false); setJinglePlayed(false); }}>↺ RESET</button>
          </div>
          <div style={{ display: "flex", gap: 4 }}>
            <button style={{ ...S.btn, background: done ? "#90ee90" : W.gray, fontWeight: done ? "bold" : "normal" }} onClick={() => { onLogSession(game.id); onClose(); }}>✓ LOG SESSION</button>
            <button style={S.btn} onClick={onClose}>✕ CLOSE</button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── GOAL LIST ─────────────────────────────────────────────────────────────────
function GoalList({ goals, onAdd, onToggle, onRemove }) {
  const [val, setVal] = useState("");
  const submit = () => { if (val.trim()) { onAdd(val.trim()); setVal(""); } };
  return (
    <div>
      <div style={{ ...S.inset, marginBottom: 4, maxHeight: 90, overflowY: "auto" }}>
        {goals.length === 0 && <div style={{ fontSize: 10, fontFamily: "'Courier New', monospace", color: W.dark, fontStyle: "italic" }}>No goals yet</div>}
        {goals.map(g => (
          <div key={g.id} style={{ display: "flex", alignItems: "center", gap: 4, marginBottom: 2 }}>
            <input type="checkbox" checked={g.done} onChange={() => onToggle(g.id)} style={{ cursor: "pointer" }} />
            <span style={{ fontFamily: "'Courier New', monospace", fontSize: 10, flex: 1, textDecoration: g.done ? "line-through" : "none", color: g.isRollCredits ? "#800000" : g.done ? W.dark : W.black, fontWeight: g.isRollCredits ? "bold" : "normal" }}>
              {g.isRollCredits ? "★ ROLL CREDITS (+10 pts)" : g.text}
              {!g.isRollCredits && !g.done && <span style={{ color: W.dark, fontSize: 9 }}> (+1 pt)</span>}
            </span>
            {!g.isRollCredits && <button style={{ ...S.btnSm, padding: "0 4px", fontSize: 9 }} onClick={() => onRemove(g.id)}>✕</button>}
          </div>
        ))}
      </div>
      <div style={{ display: "flex", gap: 4 }}>
        <input style={{ ...S.inp, flex: 1, fontSize: 10 }} placeholder="Add goal..." value={val} onChange={e => setVal(e.target.value)} onKeyDown={e => e.key === "Enter" && submit()} />
        <button style={S.btnSm} onClick={submit}>+ADD</button>
      </div>
    </div>
  );
}

// ── GAME CARD ─────────────────────────────────────────────────────────────────
function GameCard({ game, platforms, onLog, onPromote, onTimer, onGoalAdd, onGoalToggle, onGoalRemove, onDelete, onPlatformChange, onAddPlatform, compact }) {
  const [editPlatform, setEditPlatform] = useState(false);
  const sc = STAGE_COLOR[game.stage] || W.blue;
  const maxSess = STAGE_SESSIONS[game.stage];
  const canPromote = game.stage === "Taste" ? game.sessions >= 4 : game.stage === "Feel" ? game.sessions >= 10 : game.stage === "Playing" || game.stage === "Beater";
  const nextStage = { Taste: "Feel", Feel: "Playing", Playing: "Beater", Beater: "Completed" };
  const hrs = Math.floor((game.sessions * 30) / 60), mins = (game.sessions * 30) % 60;

  if (compact) return (
    <div style={{ ...S.panel, marginBottom: 4 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6, padding: "4px 8px" }}>
        <div style={{ width: 8, height: 8, background: sc, flexShrink: 0 }} />
        <span style={{ fontFamily: "'Courier New', monospace", fontSize: 11, flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontWeight: "bold" }}>{game.title}</span>
        {game.platform && <span style={{ fontFamily: "'Courier New', monospace", fontSize: 9, color: W.dark, border: `1px solid ${W.dark}`, padding: "0 3px", whiteSpace: "nowrap" }}>{game.platform}</span>}
        <span style={{ fontFamily: "'Courier New', monospace", fontSize: 9, color: W.dark, whiteSpace: "nowrap" }}>{game.sessions} sess / {hrs}h {mins}m</span>
        <button style={S.btnSm} onClick={() => onTimer(game)}>⏱</button>
        <button style={S.btnSm} onClick={() => onLog(game.id)}>+</button>
        <ConfirmBtn label="🗑" onConfirm={() => onDelete(game.id)} danger />
      </div>
    </div>
  );

  return (
    <div style={{ ...S.panel }}>
      <TitleBar title={`${game.title}  [${game.stage.toUpperCase()}]`} color={sc} />
      <div style={{ padding: 8 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 6 }}>
          <div>
            <div style={{ fontSize: 9, fontFamily: "'Courier New', monospace", color: W.dark }}>{STAGE_DESC[game.stage]}</div>
            <div style={{ fontSize: 10, fontFamily: "'Courier New', monospace", color: W.darker }}>Total: {game.sessions} sessions ({hrs}h {mins}m)</div>
            <div style={{ display: "flex", alignItems: "center", gap: 4, marginTop: 2 }}>
              {editPlatform
                ? <PlatformSelect value={game.platform} platforms={platforms} onChange={v => { onPlatformChange(game.id, v); setEditPlatform(false); }} onAdd={onAddPlatform} style={{ fontSize: 9, padding: "0 2px" }} />
                : <><span style={{ fontSize: 9, fontFamily: "'Courier New', monospace", color: W.dark }}>Platform: {game.platform || "—"}</span><button style={{ ...S.btnSm, fontSize: 8, padding: "0 3px" }} onClick={() => setEditPlatform(true)}>✎</button></>
              }
            </div>
          </div>
          <div style={{ display: "flex", gap: 3 }}>
            <button style={S.btnSm} onClick={() => onTimer(game)}>⏱ TIMER</button>
            <button style={S.btnSm} onClick={() => onLog(game.id)}>+ SESSION</button>
            <ConfirmBtn label="🗑" onConfirm={() => onDelete(game.id)} danger />
          </div>
        </div>
        {maxSess && (
          <div style={{ marginBottom: 6 }}>
            <div style={{ fontSize: 9, fontFamily: "'Courier New', monospace", color: W.dark, marginBottom: 2 }}>{game.stage} progress:</div>
            <ProgressBar val={Math.min(game.sessions - (game.stage === "Feel" ? 4 : 0), maxSess)} max={maxSess} color={sc} />
          </div>
        )}
        {(game.stage === "Playing" || game.stage === "Beater") && (
          <div style={{ marginBottom: 6 }}>
            <div style={{ fontSize: 9, fontFamily: "'Courier New', monospace", color: W.dark, marginBottom: 2 }}>Goals:</div>
            <GoalList goals={game.goals || []} onAdd={t => onGoalAdd(game.id, t)} onToggle={id => onGoalToggle(game.id, id)} onRemove={id => onGoalRemove(game.id, id)} />
          </div>
        )}
        {game.stage !== "Completed"
          ? <div style={{ display: "flex", justifyContent: "flex-end", gap: 4 }}>
              <button style={{ ...S.btnSm, opacity: 0.7 }} onClick={() => onPromote(game.id, true)}>▲ SKIP</button>
              <button style={{ ...S.btnSm, background: canPromote ? "#90ee90" : W.gray, fontWeight: canPromote ? "bold" : "normal", opacity: canPromote ? 1 : 0.6, cursor: canPromote ? "pointer" : "default" }} onClick={() => canPromote && onPromote(game.id, false)}>
                {game.stage === "Beater" ? "★ ROLL CREDITS" : `▲ PROMOTE → ${nextStage[game.stage]}`}
              </button>
            </div>
          : <div style={{ textAlign: "center", padding: 4, background: "#004000", fontFamily: "'Courier New', monospace", fontSize: 10, color: "#90ee90", border: "1px solid #008000" }}>★ CREDITS ROLLED — GAME BEATEN ★</div>
        }
      </div>
    </div>
  );
}

// ── HELP MODAL ────────────────────────────────────────────────────────────────
function HelpModal({ onClose }) {
  const stages = [
    { name: "Taste", color: STAGE_COLOR.Taste, req: "4 × 30-min sessions", desc: "First contact. Two hours to decide if the game clicks. Promote or delete." },
    { name: "Feel", color: STAGE_COLOR.Feel, req: "6 × 30-min sessions", desc: "Three more hours to feel out the mechanics and loop." },
    { name: "Playing", color: STAGE_COLOR.Playing, req: "Track sessions + goals", desc: "You're in. Set in-game goals — each one completed awards +1 pt." },
    { name: "Beater", color: STAGE_COLOR.Beater, req: "Sessions + Roll Credits", desc: "Full commitment. Roll Credits task auto-added. Completion = +10 pts." },
    { name: "Completed", color: STAGE_COLOR.Completed, req: "Roll Credits checked", desc: "Done. Joins your hall of fame." },
  ];
  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000 }}>
      <div style={{ ...S.panel, width: 440 }}>
        <TitleBar title="Game Tracker EGE — Help" />
        <div style={{ padding: 12, maxHeight: "85vh", overflowY: "auto" }}>
          <div style={{ ...S.inset, marginBottom: 10, padding: "6px 10px", background: "#000040", color: "#90d0ff" }}>
            <div style={{ fontFamily: "'Courier New', monospace", fontSize: 11, fontWeight: "bold", marginBottom: 4 }}>GAME TRACKER — EXTREME GAMER EDITION V1</div>
            <div style={{ fontFamily: "'Courier New', monospace", fontSize: 10, lineHeight: 1.6 }}>A personal game progression and reward system built on 30-minute focus sessions.</div>
          </div>
          {stages.map((s, i) => (
            <div key={s.name} style={{ ...S.inset, marginBottom: 6, padding: "6px 8px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                <div style={{ background: s.color, color: W.white, fontFamily: "'Courier New', monospace", fontSize: 10, fontWeight: "bold", padding: "1px 8px" }}>{s.name.toUpperCase()}</div>
                <div style={{ fontFamily: "'Courier New', monospace", fontSize: 9, color: W.dark }}>{s.req}</div>
                {i < stages.length - 1 && <div style={{ marginLeft: "auto", fontSize: 9, fontFamily: "'Courier New', monospace", color: W.dark }}>→ {stages[i+1].name}</div>}
              </div>
              <div style={{ fontFamily: "'Courier New', monospace", fontSize: 10, color: W.darker }}>{s.desc}</div>
            </div>
          ))}
          <div style={{ ...S.inset, padding: "8px 10px", background: "#fffff0", marginBottom: 10 }}>
            <div style={{ fontFamily: "'Courier New', monospace", fontSize: 10, fontWeight: "bold", marginBottom: 4 }}>POINTS & REWARDS</div>
            <div style={{ fontFamily: "'Courier New', monospace", fontSize: 10, color: W.darker, lineHeight: 1.7 }}>
              +1 pt per session logged<br/>
              +1 pt per goal completed (Playing / Beater)<br/>
              +10 pts for Roll Credits on a Beater game<br/>
              1 pt = $1 when pricing prizes<br/>
              Purchase tickets in REWARDS → Redeem to use them
            </div>
          </div>
          <div style={{ ...S.inset, padding: "8px 10px", background: "#f0f0ff", marginBottom: 10 }}>
            <div style={{ fontFamily: "'Courier New', monospace", fontSize: 10, fontWeight: "bold", marginBottom: 4 }}>TIPS</div>
            <div style={{ fontFamily: "'Courier New', monospace", fontSize: 10, color: W.darker, lineHeight: 1.7 }}>
              • Use File → Backup & Restore to move data between devices<br/>
              • ▲ SKIP promotes a game without meeting session requirements<br/>
              • Add games directly to any stage when you add them<br/>
              • View → Compact for a quick-glance list of all active games<br/>
              • File menu shows a live snapshot of all active games
            </div>
          </div>
          <div style={{ display: "flex", justifyContent: "flex-end" }}><button style={{ ...S.btn, fontWeight: "bold" }} onClick={onClose}>OK</button></div>
        </div>
      </div>
    </div>
  );
}

// ── BACKUP MODAL ──────────────────────────────────────────────────────────────
function BackupModal({ onClose, onBackup, onRestore }) {
  const [status, setStatus] = useState("");
  const fileRef = useRef(null);
  const handleFile = e => {
    const file = e.target.files[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      try {
        const data = JSON.parse(ev.target.result);
        if (!data.games) { setStatus("ERROR: Invalid backup file."); return; }
        onRestore(data); setStatus("Backup restored successfully!");
      } catch { setStatus("ERROR: Could not parse file."); }
    };
    reader.readAsText(file);
  };
  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000 }}>
      <div style={{ ...S.panel, width: 360 }}>
        <TitleBar title="Backup & Restore" />
        <div style={{ padding: 14 }}>
          <div style={{ ...S.inset, marginBottom: 10, padding: "8px 10px", background: "#f0fff0" }}>
            <div style={{ fontFamily: "'Courier New', monospace", fontSize: 10, fontWeight: "bold", marginBottom: 4 }}>BACKUP</div>
            <div style={{ fontFamily: "'Courier New', monospace", fontSize: 10, color: W.darker, marginBottom: 8 }}>Download all data as a JSON file. Use this to transfer to another device or keep a safe copy.</div>
            <button style={{ ...S.btn, background: "#90ee90", fontWeight: "bold" }} onClick={() => { onBackup(); setStatus("Backup downloaded!"); }}>⬇ DOWNLOAD BACKUP</button>
          </div>
          <div style={{ ...S.inset, marginBottom: 10, padding: "8px 10px", background: "#fff0f0" }}>
            <div style={{ fontFamily: "'Courier New', monospace", fontSize: 10, fontWeight: "bold", marginBottom: 4 }}>RESTORE</div>
            <div style={{ fontFamily: "'Courier New', monospace", fontSize: 10, color: W.darker, marginBottom: 8 }}>Load a backup file. This will overwrite your current data.</div>
            <input ref={fileRef} type="file" accept=".json" style={{ display: "none" }} onChange={handleFile} />
            <button style={{ ...S.btn, background: "#ffcccc", fontWeight: "bold" }} onClick={() => fileRef.current.click()}>⬆ LOAD BACKUP FILE</button>
          </div>
          {status && <div style={{ ...S.inset, padding: "4px 8px", marginBottom: 10, fontFamily: "'Courier New', monospace", fontSize: 10, color: status.startsWith("ERROR") ? "#800000" : "#006000" }}>{status}</div>}
          <div style={{ display: "flex", justifyContent: "flex-end" }}><button style={S.btn} onClick={onClose}>Close</button></div>
        </div>
      </div>
    </div>
  );
}

// ── CALENDAR ──────────────────────────────────────────────────────────────────
function CalendarView({ history }) {
  const now = new Date();
  const [viewYear, setViewYear] = useState(now.getFullYear());
  const [viewMonth, setViewMonth] = useState(now.getMonth());
  const firstDay = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const label = new Date(viewYear, viewMonth).toLocaleDateString("en-US", { month: "long", year: "numeric" });
  const counts = {};
  history.forEach(h => { const d = new Date(h.ts); if (d.getFullYear() === viewYear && d.getMonth() === viewMonth) { counts[d.getDate()] = (counts[d.getDate()] || 0) + 1; } });
  const maxC = Math.max(...Object.values(counts), 1);
  const prev = () => viewMonth === 0 ? (setViewYear(y => y-1), setViewMonth(11)) : setViewMonth(m => m-1);
  const next = () => viewMonth === 11 ? (setViewYear(y => y+1), setViewMonth(0)) : setViewMonth(m => m+1);
  const cells = []; for (let i = 0; i < firstDay; i++) cells.push(null); for (let d = 1; d <= daysInMonth; d++) cells.push(d);
  const isToday = d => d === now.getDate() && viewMonth === now.getMonth() && viewYear === now.getFullYear();
  return (
    <div style={{ ...S.inset }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
        <button style={S.btnSm} onClick={prev}>◀</button>
        <span style={{ fontFamily: "'Courier New', monospace", fontSize: 10, fontWeight: "bold", color: W.darker }}>{label.toUpperCase()}</span>
        <button style={S.btnSm} onClick={next}>▶</button>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(7,1fr)", gap: 2, marginBottom: 3 }}>
        {["Su","Mo","Tu","We","Th","Fr","Sa"].map(d => <div key={d} style={{ textAlign: "center", fontSize: 8, fontFamily: "'Courier New', monospace", color: W.dark }}>{d}</div>)}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(7,1fr)", gap: 2 }}>
        {cells.map((d, i) => {
          if (!d) return <div key={`e${i}`} />;
          const c = counts[d] || 0, alpha = c > 0 ? Math.max(0.25, c/maxC) : 0;
          const bg = c > 0 ? `rgba(0,0,128,${alpha})` : "transparent", fg = alpha > 0.5 ? W.white : W.black;
          return (
            <div key={d} style={{ background: bg, border: isToday(d) ? "1px solid #800000" : `1px solid ${c > 0 ? "#000060" : "#e0e0e0"}`, textAlign: "center", padding: "2px 1px" }}>
              <div style={{ fontSize: 9, fontFamily: "'Courier New', monospace", color: fg, fontWeight: isToday(d) ? "bold" : "normal" }}>{d}</div>
              {c > 0 && <div style={{ fontSize: 7, fontFamily: "'Courier New', monospace", color: fg }}>{c}s</div>}
            </div>
          );
        })}
      </div>
      <div style={{ marginTop: 5, fontSize: 8, fontFamily: "'Courier New', monospace", color: W.dark }}>
        {Object.values(counts).reduce((a,b)=>a+b,0)} sessions · {Object.keys(counts).length} active days
      </div>
    </div>
  );
}

// ── HISTORY EDIT MODAL ────────────────────────────────────────────────────────
function HistoryEditModal({ entry, games, onSave, onClose }) {
  const [dateVal, setDateVal] = useState(toDateStr(entry.ts));
  const [timeVal, setTimeVal] = useState(toTimeStr(entry.ts));
  const [gameId, setGameId] = useState(entry.gameId);
  const [stage, setStage] = useState(entry.stage);
  const save = () => { const ts = new Date(`${dateVal}T${timeVal}`).getTime(); if (!isNaN(ts)) onSave({ ...entry, ts, gameId: Number(gameId), stage }); };
  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000 }}>
      <div style={{ ...S.panel, width: 300 }}>
        <TitleBar title="Edit Session Entry" />
        <div style={{ padding: 12 }}>
          <div style={{ fontSize: 11, marginBottom: 4 }}>Game:</div>
          <select value={gameId} onChange={e => setGameId(e.target.value)} style={{ ...S.inp, width: "100%", marginBottom: 8, boxSizing: "border-box" }}>{games.map(g => <option key={g.id} value={g.id}>{g.title}</option>)}</select>
          <div style={{ fontSize: 11, marginBottom: 4 }}>Stage:</div>
          <select value={stage} onChange={e => setStage(e.target.value)} style={{ ...S.inp, width: "100%", marginBottom: 8, boxSizing: "border-box" }}>{STAGES.map(s => <option key={s} value={s}>{s}</option>)}</select>
          <div style={{ fontSize: 11, marginBottom: 4 }}>Date:</div>
          <input type="date" value={dateVal} onChange={e => setDateVal(e.target.value)} style={{ ...S.inp, width: "100%", marginBottom: 8, boxSizing: "border-box" }} />
          <div style={{ fontSize: 11, marginBottom: 4 }}>Time:</div>
          <input type="time" value={timeVal} onChange={e => setTimeVal(e.target.value)} style={{ ...S.inp, width: "100%", marginBottom: 12, boxSizing: "border-box" }} />
          <div style={{ display: "flex", gap: 4, justifyContent: "flex-end" }}>
            <button style={{ ...S.btn, background: "#90ee90", fontWeight: "bold" }} onClick={save}>SAVE</button>
            <button style={S.btn} onClick={onClose}>Cancel</button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── REDEEM MODAL ──────────────────────────────────────────────────────────────
function RedeemModal({ token, onConfirm, onClose }) {
  const [note, setNote] = useState("");
  const [actualVal, setActualVal] = useState("");
  const actualPts = actualVal && parseFloat(actualVal) >= 0 ? Math.ceil(parseFloat(actualVal)) : null;
  const refund = actualPts !== null ? Math.max(0, token.pointsSpent - actualPts) : 0;
  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000 }}>
      <div style={{ ...S.panel, width: 320 }}>
        <TitleBar title={`REDEEM: ${token.prizeName}`} color="#006000" />
        <div style={{ padding: 12 }}>
          <div style={{ fontSize: 10, fontFamily: "'Courier New', monospace", color: W.dark, marginBottom: 8 }}>Ticket purchased for <b>{token.pointsSpent} pts</b>. Enter what you actually paid to refund any difference.</div>
          <div style={{ fontSize: 11, marginBottom: 4 }}>Actual $ value paid:</div>
          <input type="number" min="0" step="0.01" style={{ ...S.inp, width: 120, marginBottom: 6 }} value={actualVal} onChange={e => setActualVal(e.target.value)} placeholder="0.00" />
          {refund > 0 && <div style={{ fontSize: 10, fontFamily: "'Courier New', monospace", color: "#006000", marginBottom: 8 }}>+{refund} pts will be refunded</div>}
          <div style={{ fontSize: 11, marginBottom: 4 }}>Note (optional):</div>
          <input style={{ ...S.inp, width: "100%", boxSizing: "border-box", marginBottom: 12 }} value={note} onChange={e => setNote(e.target.value)} placeholder="Add a note..." />
          <div style={{ display: "flex", gap: 4, justifyContent: "flex-end" }}>
            <button style={{ ...S.btn, background: "#90ee90", fontWeight: "bold" }} onClick={() => onConfirm(note, actualVal, refund)}>★ CONFIRM REDEEM</button>
            <button style={S.btn} onClick={onClose}>Cancel</button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── STATS PANEL ───────────────────────────────────────────────────────────────
function StatsPanel({ games, history, rewardLog, onHistoryEdit, onHistoryDelete }) {
  const [sub, setSub] = useState("overview");
  const [editEntry, setEditEntry] = useState(null);
  const [confirmDelIdx, setConfirmDelIdx] = useState(null);

  const totalSess = games.reduce((a, g) => a + g.sessions, 0);
  const earned = calcPoints(games, history), spent = calcSpent(rewardLog), refunded = calcRefunded(rewardLog);
  const gameHours = [...games].sort((a,b) => b.sessions - a.sessions).slice(0, 8);
  const maxSess = gameHours[0]?.sessions || 1;
  const dowLabels = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
  const dowCounts = Array(7).fill(0); history.forEach(h => dowCounts[new Date(h.ts).getDay()]++);
  const maxDow = Math.max(...dowCounts, 1);
  const DAY = 86400000, now = Date.now();
  const last30 = Array.from({length:30},(_,i) => { const d = new Date(now-(29-i)*DAY); const count = history.filter(h => { const hd = new Date(h.ts); return hd.getFullYear()===d.getFullYear()&&hd.getMonth()===d.getMonth()&&hd.getDate()===d.getDate(); }).length; return { label:`${d.getMonth()+1}/${d.getDate()}`, count }; });
  const maxDay = Math.max(...last30.map(d=>d.count), 1);
  const enriched = [...history].sort((a,b) => b.ts-a.ts).map((h,i) => ({ ...h, idx:i, gameTitle: games.find(g=>g.id===h.gameId)?.title||"Unknown", stageColor: STAGE_COLOR[h.stage]||W.dark }));
  const PAD = {l:8,r:8,t:8,b:20}, CH = 100;
  const platCounts = {}; games.forEach(g => { if (g.platform) platCounts[g.platform] = (platCounts[g.platform]||0)+1; });
  const platEntries = Object.entries(platCounts).sort((a,b) => b[1]-a[1]);
  const maxPlat = platEntries[0]?.[1]||1;

  const exportTxt = () => {
    const lines = ["GAME TRACKER — EXTREME GAMER EDITION V1", `Export: ${new Date().toLocaleString()}`, "", "=== SUMMARY ===", `Games: ${games.length}  Sessions: ${totalSess}  Hours: ${(totalSess*0.5).toFixed(1)}  Beaten: ${games.filter(g=>g.stage==="Completed").length}`, `Points Earned: ${earned}  Spent: ${spent}  Available: ${earned-spent+refunded}`, "", "=== GAMES ===", "Title | Platform | Stage | Sessions | Hours", ...games.map(g=>`${g.title} | ${g.platform||"—"} | ${g.stage} | ${g.sessions} | ${(g.sessions*0.5).toFixed(1)}h`), "", "=== SESSION LOG ===", "Date | Time | Game | Stage", ...[...history].sort((a,b)=>b.ts-a.ts).map(h=>{const d=new Date(h.ts),gm=games.find(g=>g.id===h.gameId);return `${d.toLocaleDateString()} | ${d.toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"})} | ${gm?.title||"Unknown"} | ${h.stage}`;})];
    downloadFile(lines.join("\n"), "ege-stats.txt", "text/plain");
  };
  const exportCsv = () => {
    const esc = v => `"${String(v).replace(/"/g,'""')}"`;
    const rows = [["Title","Platform","Stage","Sessions","Hours"].map(esc).join(","), ...games.map(g=>[g.title,g.platform||"",g.stage,g.sessions,(g.sessions*0.5).toFixed(1)].map(esc).join(",")), "", ["Date","Time","Game","Stage"].map(esc).join(","), ...[...history].sort((a,b)=>b.ts-a.ts).map(h=>{const d=new Date(h.ts),gm=games.find(g=>g.id===h.gameId);return[d.toLocaleDateString(),d.toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"}),gm?.title||"Unknown",h.stage].map(esc).join(",");})];
    downloadFile(rows.join("\n"), "ege-stats.csv", "text/csv");
  };

  return (
    <div>
      <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:8 }}>
        <div style={{ display:"flex", gap:0, borderBottom:`2px solid ${W.dark}`, flex:1 }}>
          {["overview","by game","over time","history"].map(t => (
            <button key={t} style={{...S.btnSm, background:sub===t?W.white:W.gray, borderBottom:sub===t?"none":undefined, marginBottom:sub===t?-2:0, position:"relative", zIndex:sub===t?1:0, textTransform:"uppercase", fontSize:9, padding:"2px 10px"}} onClick={()=>setSub(t)}>{t}</button>
          ))}
        </div>
        <div style={{ display:"flex", gap:3, marginLeft:8 }}>
          <button style={{...S.btnSm, fontSize:9}} onClick={exportTxt}>⬇ TXT</button>
          <button style={{...S.btnSm, fontSize:9}} onClick={exportCsv}>⬇ CSV</button>
        </div>
      </div>

      {sub==="overview" && (
        <div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:6,marginBottom:8}}>
            {[["GAMES",games.length],["SESSIONS",totalSess],["HOURS",(totalSess*0.5).toFixed(1)],["BEATEN",games.filter(g=>g.stage==="Completed").length]].map(([l,v])=>(
              <div key={l} style={{...S.inset,textAlign:"center",padding:"8px 4px"}}><div style={{fontSize:9,fontFamily:"'Courier New', monospace",color:W.dark}}>{l}</div><div style={{fontSize:22,fontWeight:"bold",fontFamily:"'Courier New', monospace",color:W.blue}}>{v}</div></div>
            ))}
          </div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:6,marginBottom:10}}>
            {[["PTS EARNED",earned,"#006000"],["PTS SPENT",spent,"#800000"],["PTS REFUNDED",refunded,"#000080"]].map(([l,v,c])=>(
              <div key={l} style={{...S.inset,textAlign:"center",padding:"6px 4px"}}><div style={{fontSize:9,fontFamily:"'Courier New', monospace",color:W.dark}}>{l}</div><div style={{fontSize:18,fontWeight:"bold",fontFamily:"'Courier New', monospace",color:c}}>{v}</div></div>
            ))}
          </div>
          <div style={{fontSize:10,fontFamily:"'Courier New', monospace",color:W.dark,marginBottom:4}}>GAMES BY STAGE:</div>
          <div style={{...S.inset,marginBottom:10}}>
            {STAGES.map(s=>{const cnt=games.filter(g=>g.stage===s).length,pct=games.length?Math.round((cnt/games.length)*100):0;return(
              <div key={s} style={{display:"flex",alignItems:"center",gap:6,marginBottom:4}}>
                <div style={{width:62,fontSize:9,fontFamily:"'Courier New', monospace",color:STAGE_COLOR[s]}}>{s.toUpperCase()}</div>
                <div style={{flex:1,background:"#e0e0e0",height:10,border:`1px solid ${W.dark}`}}><div style={{width:`${pct}%`,height:"100%",background:STAGE_COLOR[s]}}/></div>
                <div style={{width:24,fontSize:9,fontFamily:"'Courier New', monospace",textAlign:"right"}}>{cnt}</div>
              </div>
            );})}
          </div>
          <div style={{fontSize:10,fontFamily:"'Courier New', monospace",color:W.dark,marginBottom:4}}>PLATFORMS:</div>
          <div style={{...S.inset,marginBottom:10}}>
            {platEntries.length===0&&<div style={{fontSize:10,fontFamily:"'Courier New', monospace",color:W.dark}}>No platform data.</div>}
            {platEntries.map(([p,cnt])=>{const pct=Math.round((cnt/maxPlat)*100);return(
              <div key={p} style={{display:"flex",alignItems:"center",gap:6,marginBottom:4}}>
                <div style={{width:90,fontSize:9,fontFamily:"'Courier New', monospace",color:W.darker,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{p}</div>
                <div style={{flex:1,background:"#e0e0e0",height:10,border:`1px solid ${W.dark}`}}><div style={{width:`${pct}%`,height:"100%",background:"#008080"}}/></div>
                <div style={{width:24,fontSize:9,fontFamily:"'Courier New', monospace",textAlign:"right"}}>{cnt}</div>
              </div>
            );})}
          </div>
          <div style={{fontSize:10,fontFamily:"'Courier New', monospace",color:W.dark,marginBottom:4}}>SESSIONS BY DAY OF WEEK:</div>
          <div style={{...S.inset,marginBottom:10}}>
            <div style={{display:"flex",alignItems:"flex-end",gap:4,height:60}}>
              {dowCounts.map((c,i)=>(
                <div key={i} style={{flex:1,display:"flex",flexDirection:"column",alignItems:"center",gap:2}}>
                  <div style={{width:"100%",background:W.blue,height:Math.round((c/maxDow)*44),minHeight:c>0?2:0}}/>
                  <div style={{fontSize:8,fontFamily:"'Courier New', monospace",color:W.dark}}>{dowLabels[i]}</div>
                </div>
              ))}
            </div>
          </div>
          <div style={{fontSize:10,fontFamily:"'Courier New', monospace",color:W.dark,marginBottom:4}}>MONTHLY CALENDAR:</div>
          <CalendarView history={history}/>
        </div>
      )}

      {sub==="by game" && (
        <div>
          <div style={{fontSize:10,fontFamily:"'Courier New', monospace",color:W.dark,marginBottom:6}}>TIME PLAYED PER GAME:</div>
          <div style={{...S.inset}}>
            {gameHours.length===0&&<div style={{fontSize:10,fontFamily:"'Courier New', monospace",color:W.dark}}>No data yet.</div>}
            {gameHours.map(g=>{const h=(g.sessions*0.5).toFixed(1),pct=Math.round((g.sessions/maxSess)*100);return(
              <div key={g.id} style={{marginBottom:6}}>
                <div style={{display:"flex",justifyContent:"space-between",fontSize:10,fontFamily:"'Courier New', monospace",marginBottom:2}}>
                  <span style={{color:STAGE_COLOR[g.stage]}}>■</span>
                  <span style={{flex:1,marginLeft:4,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{g.title}</span>
                  {g.platform&&<span style={{fontSize:9,color:W.dark,marginLeft:4,border:`1px solid ${W.dark}`,padding:"0 2px"}}>{g.platform}</span>}
                  <span style={{color:W.dark,marginLeft:8,whiteSpace:"nowrap"}}>{g.sessions}s/{h}h</span>
                </div>
                <div style={{background:"#e0e0e0",height:10,border:`1px solid ${W.dark}`}}><div style={{width:`${pct}%`,height:"100%",background:STAGE_COLOR[g.stage]}}/></div>
              </div>
            );})}
          </div>
        </div>
      )}

      {sub==="over time" && (
        <div>
          <div style={{fontSize:10,fontFamily:"'Courier New', monospace",color:W.dark,marginBottom:6}}>SESSIONS PER DAY — LAST 30 DAYS:</div>
          <div style={{...S.inset,overflowX:"auto"}}>
            <svg width={580} height={120} style={{display:"block"}}>
              {[0.25,0.5,0.75,1].map(f=><line key={f} x1={PAD.l} x2={572} y1={PAD.t+(1-f)*CH} y2={PAD.t+(1-f)*CH} stroke="#d0d0d0" strokeWidth={0.5}/>)}
              {last30.map((d,i)=>{const bw=564/30,bh=(d.count/maxDay)*CH,x=PAD.l+i*bw+bw*0.1,y=PAD.t+CH-bh;return(
                <g key={i}>
                  {d.count>0&&<rect x={x} y={y} width={bw*0.8} height={bh} fill={W.blue} stroke="#000060" strokeWidth={0.5}/>}
                  {d.count>0&&<text x={x+bw*0.4} y={y-2} textAnchor="middle" fontSize={8} fill={W.darker}>{d.count}</text>}
                  {i%5===0&&<text x={x+bw*0.4} y={PAD.t+CH+14} textAnchor="middle" fontSize={7} fill={W.dark}>{d.label}</text>}
                </g>
              );})}
            </svg>
          </div>
          <div style={{fontSize:10,fontFamily:"'Courier New', monospace",color:W.dark,margin:"10px 0 6px"}}>CUMULATIVE HOURS:</div>
          <div style={{...S.inset}}>
            {(()=>{
              const sorted=[...history].sort((a,b)=>a.ts-b.ts);
              if(sorted.length<2) return <div style={{fontSize:10,fontFamily:"'Courier New', monospace",color:W.dark}}>Need more sessions.</div>;
              const CW=560,CH2=80,pts=sorted.map((_,i)=>{const x=PAD.l+(i/(sorted.length-1))*(CW-PAD.l-PAD.r),y=PAD.t+CH2-((i+1)/sorted.length)*CH2;return `${x},${y}`;}).join(" ");
              return <svg width={CW} height={CH2+PAD.t+PAD.b} style={{display:"block"}}><polyline points={pts} fill="none" stroke={W.blue} strokeWidth={1.5}/><text x={PAD.l} y={PAD.t+CH2+14} fontSize={8} fill={W.dark}>{new Date(sorted[0].ts).toLocaleDateString()}</text><text x={CW-PAD.r} y={PAD.t+CH2+14} textAnchor="end" fontSize={8} fill={W.dark}>{new Date(sorted[sorted.length-1].ts).toLocaleDateString()}</text><text x={CW/2} y={PAD.t+CH2+14} textAnchor="middle" fontSize={8} fill={W.dark}>{(sorted.length*0.5).toFixed(1)} hrs</text></svg>;
            })()}
          </div>
        </div>
      )}

      {sub==="history" && (
        <div>
          <div style={{fontSize:10,fontFamily:"'Courier New', monospace",color:W.dark,marginBottom:6}}>SESSION LOG — {history.length} entries:</div>
          <div style={{...S.inset,maxHeight:380,overflowY:"auto"}}>
            {enriched.length===0&&<div style={{fontSize:10,fontFamily:"'Courier New', monospace",color:W.dark}}>No sessions yet.</div>}
            <table style={{width:"100%",borderCollapse:"collapse",fontSize:10,fontFamily:"'Courier New', monospace"}}>
              <thead><tr style={{borderBottom:`1px solid ${W.dark}`}}>{["DATE","TIME","GAME","STAGE","",""].map((h,i)=><th key={i} style={{textAlign:"left",padding:"2px 4px",fontSize:9,color:W.dark,fontWeight:"normal"}}>{h}</th>)}</tr></thead>
              <tbody>
                {enriched.map((h,i)=>{
                  const d=new Date(h.ts);
                  return <tr key={i} style={{borderBottom:`1px solid #e0e0e0`,background:i%2===0?W.white:"#f5f5f5"}}>
                    <td style={{padding:"2px 4px"}}>{d.toLocaleDateString()}</td>
                    <td style={{padding:"2px 4px"}}>{d.toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"})}</td>
                    <td style={{padding:"2px 4px",maxWidth:130,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{h.gameTitle}</td>
                    <td style={{padding:"2px 4px",color:h.stageColor,whiteSpace:"nowrap"}}>{h.stage}</td>
                    <td style={{padding:"2px 2px"}}><button style={{...S.btnSm,fontSize:8,padding:"0 3px"}} onClick={()=>setEditEntry(h)}>✎</button></td>
                    <td style={{padding:"2px 2px"}}>
                      {confirmDelIdx!==i
                        ? <button style={{...S.btnSm,fontSize:8,padding:"0 3px",color:"#800000"}} onClick={()=>setConfirmDelIdx(i)}>🗑</button>
                        : <span style={{display:"flex",gap:2}}><button style={{...S.btnSm,fontSize:8,padding:"0 3px",background:"#ffcccc",color:"#800000",fontWeight:"bold"}} onClick={()=>{onHistoryDelete(h);setConfirmDelIdx(null);}}>DEL</button><button style={{...S.btnSm,fontSize:8,padding:"0 3px"}} onClick={()=>setConfirmDelIdx(null)}>NO</button></span>
                      }
                    </td>
                  </tr>;
                })}
              </tbody>
            </table>
          </div>
          {editEntry && <HistoryEditModal entry={editEntry} games={games} onSave={u=>{onHistoryEdit(u);setEditEntry(null);}} onClose={()=>setEditEntry(null)}/>}
        </div>
      )}
    </div>
  );
}

// ── REWARDS PANEL ─────────────────────────────────────────────────────────────
function RewardsPanel({ points, prizes, inventory, rewardLog, onAddPrize, onDeletePrize, onPurchase, onRedeem, onDeleteToken, onConfetti }) {
  const [sub, setSub] = useState("prizes");
  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState(""); const [desc, setDesc] = useState("");
  const [costMode, setCostMode] = useState("dollar"); const [dollarCost, setDollarCost] = useState(""); const [customPoints, setCustomPoints] = useState("");
  const [confirmDel, setConfirmDel] = useState(null);
  const [redeemToken, setRedeemToken] = useState(null);
  const [confirmDelToken, setConfirmDelToken] = useState(null);

  const handleAdd = () => {
    if (!name.trim()) return;
    onAddPrize({ id: Date.now(), name: name.trim(), desc: desc.trim(), dollarCost: costMode==="dollar"?dollarCost:"", customPoints: costMode==="points"?parseInt(customPoints)||0:0 });
    setName(""); setDesc(""); setDollarCost(""); setCustomPoints(""); setShowAdd(false);
  };

  return (
    <div>
      <div style={{ ...S.inset, textAlign: "center", padding: 8, marginBottom: 10, background: "#004000" }}>
        <div style={{ fontSize: 9, fontFamily: "'Courier New', monospace", color: "#90ee90" }}>AVAILABLE POINTS</div>
        <div style={{ fontSize: 32, fontWeight: "bold", fontFamily: "'Courier New', monospace", color: "#90ee90", letterSpacing: 2 }}>{points}</div>
      </div>

      <div style={{ display:"flex", gap:0, marginBottom:8, borderBottom:`2px solid ${W.dark}` }}>
        {["prizes","inventory","log"].map(t => <button key={t} style={{...S.btnSm,background:sub===t?W.white:W.gray,borderBottom:sub===t?"none":undefined,marginBottom:sub===t?-2:0,position:"relative",zIndex:sub===t?1:0,textTransform:"uppercase",fontSize:9,padding:"2px 12px"}} onClick={()=>setSub(t)}>{t}</button>)}
        {sub==="prizes" && <button style={{...S.btnSm,marginLeft:"auto",background:"#90ee90",fontWeight:"bold"}} onClick={()=>setShowAdd(v=>!v)}>+ ADD PRIZE</button>}
      </div>

      {sub==="prizes" && (
        <div>
          {showAdd && (
            <div style={{...S.panel,marginBottom:10}}>
              <TitleBar title="New Prize" color="#800080"/>
              <div style={{padding:10}}>
                <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,marginBottom:8}}>
                  <div><div style={{fontSize:10,fontFamily:"'Courier New', monospace",marginBottom:3}}>Name:</div><input style={{...S.inp,width:"100%",boxSizing:"border-box"}} value={name} onChange={e=>setName(e.target.value)} placeholder="Prize name..."/></div>
                  <div><div style={{fontSize:10,fontFamily:"'Courier New', monospace",marginBottom:3}}>Cost type:</div><select value={costMode} onChange={e=>setCostMode(e.target.value)} style={{...S.inp,width:"100%",boxSizing:"border-box"}}><option value="dollar">$ Dollar value (1pt=$1)</option><option value="points">Custom point cost</option></select></div>
                </div>
                <div style={{marginBottom:8}}><div style={{fontSize:10,fontFamily:"'Courier New', monospace",marginBottom:3}}>Description:</div><input style={{...S.inp,width:"100%",boxSizing:"border-box"}} value={desc} onChange={e=>setDesc(e.target.value)} placeholder="Optional description..."/></div>
                {costMode==="dollar"
                  ? <div style={{marginBottom:10}}><div style={{fontSize:10,fontFamily:"'Courier New', monospace",marginBottom:3}}>Dollar value ($):</div><input style={{...S.inp,width:100}} type="number" min="0" step="0.01" value={dollarCost} onChange={e=>setDollarCost(e.target.value)} placeholder="0.00"/>{dollarCost&&<span style={{fontSize:10,fontFamily:"'Courier New', monospace",color:W.dark,marginLeft:8}}>= {Math.ceil(parseFloat(dollarCost))} pts</span>}</div>
                  : <div style={{marginBottom:10}}><div style={{fontSize:10,fontFamily:"'Courier New', monospace",marginBottom:3}}>Point cost:</div><input style={{...S.inp,width:100}} type="number" min="1" value={customPoints} onChange={e=>setCustomPoints(e.target.value)} placeholder="pts"/></div>
                }
                <div style={{display:"flex",gap:4}}><button style={{...S.btn,background:"#90ee90",fontWeight:"bold"}} onClick={handleAdd}>OK</button><button style={S.btn} onClick={()=>setShowAdd(false)}>Cancel</button></div>
              </div>
            </div>
          )}
          {prizes.length===0&&!showAdd&&<div style={{...S.inset,textAlign:"center",padding:24,color:W.dark,fontSize:11}}>No prizes yet. Click [+ ADD PRIZE] to create one.</div>}
          {prizes.map(prize=>{const cost=prizePointCost(prize),canAfford=points>=cost;return(
            <div key={prize.id} style={{...S.panel,marginBottom:6}}>
              <div style={{background:"#800080",color:W.white,fontFamily:"'Courier New', monospace",fontWeight:"bold",fontSize:11,padding:"2px 6px",display:"flex",alignItems:"center",justifyContent:"space-between",userSelect:"none"}}>
                <span>■ {prize.name}</span>
                <span style={{fontSize:10,fontWeight:"normal",color:canAfford?"#90ee90":"#ffaaaa"}}>{cost} pts{prize.dollarCost?` ($${parseFloat(prize.dollarCost).toFixed(2)})`:""}</span>
              </div>
              <div style={{padding:"6px 8px",display:"flex",alignItems:"flex-start",gap:8}}>
                <div style={{flex:1}}>{prize.desc&&<div style={{fontSize:10,fontFamily:"'Courier New', monospace",color:W.darker}}>{prize.desc}</div>}</div>
                <div style={{display:"flex",flexDirection:"column",alignItems:"flex-end",gap:3}}>
                  <button style={{...S.btnSm,background:canAfford?"#90ee90":W.gray,fontWeight:canAfford?"bold":"normal",opacity:canAfford?1:0.5,cursor:canAfford?"pointer":"default"}} onClick={()=>canAfford&&onPurchase(prize)}>🎟 PURCHASE</button>
                  {!canAfford&&<span style={{fontSize:8,fontFamily:"'Courier New', monospace",color:"#800000"}}>need {cost-points} more pts</span>}
                  <div style={{display:"flex",gap:3}}>
                    {confirmDel!==prize.id
                      ?<button style={{...S.btnSm,color:"#800000"}} onClick={()=>setConfirmDel(prize.id)}>🗑</button>
                      :<><button style={{...S.btnSm,background:"#ffcccc",color:"#800000",fontWeight:"bold"}} onClick={()=>{onDeletePrize(prize.id);setConfirmDel(null);}}>DEL?</button><button style={S.btnSm} onClick={()=>setConfirmDel(null)}>NO</button></>
                    }
                  </div>
                </div>
              </div>
            </div>
          );})}
        </div>
      )}

      {sub==="inventory" && (
        <div>
          {inventory.length===0&&<div style={{...S.inset,textAlign:"center",padding:24,color:W.dark,fontSize:11}}>No tickets. Purchase prizes to earn tickets.</div>}
          {inventory.map(token=>(
            <div key={token.id} style={{...S.panel,marginBottom:6}}>
              <div style={{background:"#4a007a",color:"#dda0ff",fontFamily:"'Courier New', monospace",fontWeight:"bold",fontSize:11,padding:"2px 6px",display:"flex",alignItems:"center",justifyContent:"space-between",userSelect:"none"}}>
                <span>🎟 {token.prizeName}</span>
                <span style={{fontSize:9,fontWeight:"normal"}}>{token.pointsSpent} pts · {new Date(token.purchasedAt).toLocaleDateString()}</span>
              </div>
              <div style={{padding:"6px 8px",display:"flex",alignItems:"center",justifyContent:"space-between"}}>
                <div style={{fontSize:10,fontFamily:"'Courier New', monospace",color:W.dark}}>Purchased {new Date(token.purchasedAt).toLocaleDateString()}</div>
                <div style={{display:"flex",gap:3}}>
                  <button style={{...S.btnSm,background:"#90ee90",fontWeight:"bold"}} onClick={()=>setRedeemToken(token)}>★ REDEEM</button>
                  {confirmDelToken!==token.id
                    ?<button style={{...S.btnSm,color:"#800000"}} onClick={()=>setConfirmDelToken(token.id)}>🗑</button>
                    :<><button style={{...S.btnSm,background:"#ffcccc",color:"#800000",fontWeight:"bold"}} onClick={()=>{onDeleteToken(token.id);setConfirmDelToken(null);}}>DEL?</button><button style={S.btnSm} onClick={()=>setConfirmDelToken(null)}>NO</button></>
                  }
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {sub==="log" && (
        <div>
          <div style={{fontSize:10,fontFamily:"'Courier New', monospace",color:W.dark,marginBottom:6}}>REDEMPTION LOG ({rewardLog.length} entries):</div>
          <div style={{...S.inset,maxHeight:400,overflowY:"auto"}}>
            {rewardLog.length===0&&<div style={{fontSize:10,fontFamily:"'Courier New', monospace",color:W.dark}}>No redemptions yet.</div>}
            <table style={{width:"100%",borderCollapse:"collapse",fontSize:10,fontFamily:"'Courier New', monospace"}}>
              <thead><tr style={{borderBottom:`1px solid ${W.dark}`}}>{["DATE","PRIZE","PTS","$ PAID","REFUND","NOTES"].map(h=><th key={h} style={{textAlign:"left",padding:"2px 4px",fontSize:9,color:W.dark,fontWeight:"normal"}}>{h}</th>)}</tr></thead>
              <tbody>{[...rewardLog].sort((a,b)=>b.redeemedAt-a.redeemedAt).map((t,i)=>(
                <tr key={i} style={{borderBottom:`1px solid #e0e0e0`,background:i%2===0?W.white:"#f5f5f5"}}>
                  <td style={{padding:"2px 4px",whiteSpace:"nowrap"}}>{new Date(t.redeemedAt).toLocaleDateString()}</td>
                  <td style={{padding:"2px 4px",maxWidth:120,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{t.prizeName}</td>
                  <td style={{padding:"2px 4px",color:"#800000"}}>{t.pointsSpent}</td>
                  <td style={{padding:"2px 4px"}}>{t.actualDollarValue?`$${parseFloat(t.actualDollarValue).toFixed(2)}`:"—"}</td>
                  <td style={{padding:"2px 4px",color:"#006000"}}>{t.refundedPoints>0?`+${t.refundedPoints}`:"—"}</td>
                  <td style={{padding:"2px 4px",maxWidth:120,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap",color:W.dark}}>{t.note||"—"}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </div>
      )}

      {redeemToken && <RedeemModal token={redeemToken} onConfirm={(note,val,refund)=>{onRedeem(redeemToken,note,val,refund);setRedeemToken(null);onConfetti();}} onClose={()=>setRedeemToken(null)}/>}
    </div>
  );
}

// ── MAIN APP ──────────────────────────────────────────────────────────────────
export default function App() {
  const [games, setGames]         = useState([]);
  const [history, setHistory]     = useState([]);
  const [platforms, setPlatforms] = useState(DEFAULT_PLATFORMS);
  const [prizes, setPrizes]       = useState([]);
  const [inventory, setInventory] = useState([]);
  const [rewardLog, setRewardLog] = useState([]);
  const [loaded, setLoaded]       = useState(false);

  const [activeTab, setActiveTab]     = useState("GAMES");
  const [stageFilter, setStageFilter] = useState("ALL");
  const [compact, setCompact]         = useState(false);
  const [timerGame, setTimerGame]     = useState(null);
  const [addModal, setAddModal]       = useState(false);
  const [helpModal, setHelpModal]     = useState(false);
  const [backupModal, setBackupModal] = useState(false);
  const [confetti, setConfetti]       = useState(false);
  const [openMenu, setOpenMenu]       = useState(null);

  const [newTitle, setNewTitle]       = useState("");
  const [newStage, setNewStage]       = useState("Taste");
  const [newPlatform, setNewPlatform] = useState("PC");

  // ── persistence ──────────────────────────────────────────────────────────
  const getState = () => ({ games, history, platforms, prizes, inventory, rewardLog });

  useEffect(() => {
    (async () => {
      try {
        const res = await Promise.resolve({ value: localStorage.getItem(STORAGE_KEY) });
        if (res?.value) {
          const s = JSON.parse(res.value);
          setGames(s.games || defaultGames); setHistory(s.history || []);
          setPlatforms(s.platforms || DEFAULT_PLATFORMS); setPrizes(s.prizes || []);
          setInventory(s.inventory || []); setRewardLog(s.rewardLog || []);
        } else { setGames(defaultGames); }
      } catch { setGames(defaultGames); }
      setLoaded(true);
    })();
  }, []);

  useEffect(() => {
    if (!loaded) return;
    (async () => { try { locallocalStorage.setItem(STORAGE_KEY, JSON.stringify(getState())); } catch {} })();
  }, [games, history, platforms, prizes, inventory, rewardLog, loaded]);

  // ── derived ───────────────────────────────────────────────────────────────
  const earned   = calcPoints(games, history);
  const spent    = calcSpent(rewardLog);
  const refunded = calcRefunded(rewardLog);
  const availPts = earned - spent + refunded;

  // ── game actions ──────────────────────────────────────────────────────────
  const logSession = id => {
    const game = games.find(g => g.id === id); if (!game) return;
    setGames(gs => gs.map(g => g.id === id ? { ...g, sessions: g.sessions + 1 } : g));
    setHistory(h => [...h, { ts: Date.now(), gameId: id, stage: game.stage }]);
  };
  const promote = (id, force = false) => setGames(gs => gs.map(g => {
    if (g.id !== id) return g;
    if (!force && !{ Taste: g.sessions>=4, Feel: g.sessions>=10, Playing: true, Beater: true }[g.stage]) return g;
    const next = { Taste:"Feel", Feel:"Playing", Playing:"Beater", Beater:"Completed" }[g.stage];
    let goals = g.goals || [];
    if (next === "Beater" && !goals.find(x => x.isRollCredits)) goals = [...goals, { id: Date.now(), text:"Roll Credits", done:false, isRollCredits:true }];
    return { ...g, stage: next, goals };
  }));
  const addGoal    = (gid, text) => setGames(gs => gs.map(g => g.id===gid ? { ...g, goals:[...(g.goals||[]),{id:Date.now(),text,done:false}] } : g));
  const toggleGoal = (gid, goid) => setGames(gs => gs.map(g => g.id===gid ? { ...g, goals:g.goals.map(go => go.id===goid ? {...go,done:!go.done} : go) } : g));
  const removeGoal = (gid, goid) => setGames(gs => gs.map(g => g.id===gid ? { ...g, goals:g.goals.filter(go => go.id!==goid) } : g));
  const deleteGame = id => { setGames(gs => gs.filter(g => g.id!==id)); setHistory(h => h.filter(s => s.gameId!==id)); };
  const changePlatform = (id, plat) => setGames(gs => gs.map(g => g.id===id ? {...g,platform:plat} : g));
  const addPlatform    = name => setPlatforms(ps => [...ps, name]);
  const editHistory    = updated => setHistory(h => h.map(e => e.ts===updated.ts&&e.gameId===updated.gameId ? updated : e));
  const deleteHistory  = entry => { setHistory(h => h.filter(e => !(e.ts===entry.ts&&e.gameId===entry.gameId))); setGames(gs => gs.map(g => g.id===entry.gameId&&g.sessions>0 ? {...g,sessions:g.sessions-1} : g)); };

  // ── reward actions ────────────────────────────────────────────────────────
  const addPrize    = prize => setPrizes(ps => [...ps, prize]);
  const deletePrize = id    => setPrizes(ps => ps.filter(p => p.id!==id));
  const purchasePrize = prize => {
    const cost = prizePointCost(prize); if (availPts < cost) return;
    const token = { id:Date.now(), prizeId:prize.id, prizeName:prize.name, pointsSpent:cost, purchasedAt:Date.now() };
    setInventory(inv => [...inv, token]);
    setRewardLog(log => [...log, { ...token, redeemedAt:null, note:"", actualDollarValue:"", refundedPoints:0, pending:true }]);
  };
  const redeemToken = (token, note, actualVal, refund) => {
    setInventory(inv => inv.filter(t => t.id!==token.id));
    setRewardLog(log => log.map(e => e.id===token.id ? { ...e, redeemedAt:Date.now(), note, actualDollarValue:actualVal, refundedPoints:refund, pending:false } : e));
  };
  const deleteToken = id => { const token = inventory.find(t => t.id===id); setInventory(inv => inv.filter(t => t.id!==id)); if (token) setRewardLog(log => log.filter(e => e.id!==id)); };

  const handleAddGame = () => {
    if (!newTitle.trim()) return;
    const goals = newStage==="Beater" ? [{id:Date.now(),text:"Roll Credits",done:false,isRollCredits:true}] : [];
    setGames(gs => [...gs, {id:Date.now()+1, title:newTitle.trim(), platform:newPlatform, stage:newStage, sessions:0, goals}]);
    setNewTitle(""); setNewStage("Taste"); setNewPlatform("PC"); setAddModal(false);
  };
  const jumpToGame = game => { setActiveTab("GAMES"); setStageFilter(game.stage); setOpenMenu(null); };

  const handleBackup = () => downloadFile(JSON.stringify({...getState(),exportedAt:new Date().toISOString(),version:"1.0"},null,2), `ege-backup-${new Date().toISOString().slice(0,10)}.json`, "application/json");
  const handleRestore = data => { if(data.games) setGames(data.games); if(data.history) setHistory(data.history); if(data.platforms) setPlatforms(data.platforms); if(data.prizes) setPrizes(data.prizes); if(data.inventory) setInventory(data.inventory); if(data.rewardLog) setRewardLog(data.rewardLog); };

  // ── derived display ───────────────────────────────────────────────────────
  const totalSess  = games.reduce((a,g) => a+g.sessions, 0);
  const totalHrs   = Math.floor(totalSess*0.5), totalMins = (totalSess*30)%60;
  const stageCounts = STAGES.reduce((a,s) => ({...a,[s]:games.filter(g=>g.stage===s).length}), {});
  const displayed  = stageFilter==="ALL" ? games : games.filter(g => g.stage===stageFilter);
  const activeGames = games.filter(g => g.stage!=="Completed");

  if (!loaded) return (
    <div style={{background:"#008080",minHeight:"100vh",display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",fontFamily:"'Courier New', monospace",color:W.white,gap:12}}>
      <div style={{fontSize:16,fontWeight:"bold",letterSpacing:2}}>GAME TRACKER</div>
      <div style={{fontSize:11,color:"#90ee90",letterSpacing:1}}>EXTREME GAMER EDITION V1</div>
      <div style={{fontSize:10,color:W.gray,marginTop:8}}>Loading saved data...</div>
    </div>
  );

  return (
    <div style={{ fontFamily: "'Courier New', monospace", background: "#008080", minHeight: "100vh", padding: 8 }}>
      <Confetti active={confetti} onDone={() => setConfetti(false)} />

      <div style={{ ...S.panel, maxWidth: 700, margin: "0 auto" }}>
        {/* Title */}
        <div style={{ background: "#000040", color: "#90d0ff", fontFamily: "'Courier New', monospace", padding: "4px 8px", display: "flex", alignItems: "baseline", justifyContent: "space-between" }}>
          <span style={{ fontWeight: "bold", fontSize: 13, letterSpacing: 1 }}>GAME TRACKER</span>
          <span style={{ fontSize: 9, color: "#6090c0", letterSpacing: 1 }}>EXTREME GAMER EDITION V1</span>
        </div>

        {/* Menu bar */}
        <div style={{ background: W.gray, borderBottom: `1px solid ${W.dark}`, padding: "2px 6px", display: "flex", gap: 4, alignItems: "center" }}>
          <MenuDropdown label="File" open={openMenu==="file"} onToggle={v=>setOpenMenu(v?"file":null)}>
            <MenuItem onClick={()=>{setAddModal(true);setOpenMenu(null);}}>+ Add New Game</MenuItem>
            <MenuDivider/>
            <MenuItem onClick={()=>{setBackupModal(true);setOpenMenu(null);}}>💾 Backup & Restore...</MenuItem>
            <MenuDivider/>
            {activeGames.length===0&&<MenuItem dimmed>No active games</MenuItem>}
            {STAGES.filter(s=>s!=="Completed").map(stage=>{
              const sg=games.filter(g=>g.stage===stage); if(!sg.length) return null;
              return <div key={stage}>
                <div style={{padding:"2px 16px 1px",fontFamily:"'Courier New', monospace",fontSize:9,color:STAGE_COLOR[stage],fontWeight:"bold",letterSpacing:1}}>{stage.toUpperCase()}</div>
                {sg.map(g=>{const h=(g.sessions*0.5).toFixed(1),prog=stage==="Taste"?`${Math.min(g.sessions,4)}/4`:stage==="Feel"?`${Math.min(g.sessions-4,6)}/6`:`${g.sessions}s`;return <MenuItem key={g.id} onClick={()=>jumpToGame(g)}><span style={{color:STAGE_COLOR[g.stage]}}>■</span> {g.title}<span style={{color:W.dark,fontSize:9,marginLeft:8}}>[{prog}/{h}h]</span></MenuItem>;})}
              </div>;
            })}
          </MenuDropdown>
          <MenuDropdown label="View" open={openMenu==="view"} onToggle={v=>setOpenMenu(v?"view":null)}>
            <MenuItem onClick={()=>{setCompact(false);setOpenMenu(null);}}>{!compact?"✓ ":"   "}Expanded View</MenuItem>
            <MenuItem onClick={()=>{setCompact(true);setOpenMenu(null);}}>{compact?"✓ ":"   "}Compact View</MenuItem>
            <MenuDivider/>
            {["GAMES","STATS","REWARDS"].map(t=><MenuItem key={t} onClick={()=>{setActiveTab(t);setOpenMenu(null);}}>{activeTab===t?"✓ ":"   "}{t} Tab</MenuItem>)}
          </MenuDropdown>
          <MenuDropdown label="Help" open={openMenu==="help"} onToggle={v=>setOpenMenu(v?"help":null)}>
            <MenuItem onClick={()=>{setHelpModal(true);setOpenMenu(null);}}>How It Works</MenuItem>
            <MenuDivider/>
            <MenuItem dimmed>Extreme Gamer Edition V1</MenuItem>
          </MenuDropdown>
        </div>

        {/* Info bar */}
        <div style={{ background: W.darker, color: "#c0ffc0", padding: "3px 8px", fontSize: 10, display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
          <span>{totalSess} sess / {totalHrs}h {totalMins}m</span>
          {STAGES.map(s => stageCounts[s]>0 && <span key={s} style={{color:W.gray}}>{s}: {stageCounts[s]}</span>)}
          <span style={{marginLeft:"auto",color:"#ffff90",fontWeight:"bold"}}>★ {availPts} PTS</span>
        </div>

        {/* Main tabs */}
        <div style={{ padding: 8 }}>
          <div style={{ display:"flex", gap:0, marginBottom:8, borderBottom:`2px solid ${W.dark}` }}>
            {["GAMES","STATS","REWARDS"].map(t => (
              <button key={t} style={{...S.btnSm, background:activeTab===t?W.white:W.gray, borderBottom:activeTab===t?"none":undefined, marginBottom:activeTab===t?-2:0, position:"relative", zIndex:activeTab===t?1:0, fontSize:11, padding:"3px 14px", fontWeight:activeTab===t?"bold":"normal"}} onClick={()=>setActiveTab(t)}>{t}</button>
            ))}
            <div style={{flex:1}}/>
            <button style={{...S.btnSm, background:"#90ee90", fontWeight:"bold"}} onClick={()=>setAddModal(true)}>+ ADD GAME</button>
          </div>

          {activeTab==="GAMES" && (
            <>
              <div style={{display:"flex",gap:3,marginBottom:8,flexWrap:"wrap"}}>
                {["ALL",...STAGES].map(s => <button key={s} style={{...S.btnSm,background:stageFilter===s?W.darker:W.gray,color:stageFilter===s?W.white:W.black,fontSize:9}} onClick={()=>setStageFilter(s)}>{s}{s!=="ALL"&&stageCounts[s]?` (${stageCounts[s]})`:""}</button>)}
              </div>
              {displayed.length===0
                ? <div style={{...S.inset,textAlign:"center",padding:24,color:W.dark,fontSize:11}}>No games in [{stageFilter}].<br/><span style={{fontSize:10}}>Click [+ ADD GAME] to get started.</span></div>
                : displayed.map(g => <GameCard key={g.id} game={g} compact={compact} platforms={platforms} onLog={logSession} onPromote={promote} onTimer={g=>setTimerGame(g)} onGoalAdd={addGoal} onGoalToggle={toggleGoal} onGoalRemove={removeGoal} onDelete={deleteGame} onPlatformChange={changePlatform} onAddPlatform={addPlatform}/>)
              }
            </>
          )}
          {activeTab==="STATS"   && <StatsPanel games={games} history={history} rewardLog={rewardLog} onHistoryEdit={editHistory} onHistoryDelete={deleteHistory}/>}
          {activeTab==="REWARDS" && <RewardsPanel points={availPts} prizes={prizes} inventory={inventory} rewardLog={rewardLog} onAddPrize={addPrize} onDeletePrize={deletePrize} onPurchase={purchasePrize} onRedeem={redeemToken} onDeleteToken={deleteToken} onConfetti={()=>setConfetti(true)}/>}
        </div>

        {/* Status bar */}
        <div style={{ borderTop:`2px solid ${W.dark}`, padding:"2px 8px", display:"flex", gap:8, fontSize:9, color:W.dark }}>
          <div style={{...S.inset,padding:"1px 6px",flex:1}}>{games.length} game(s) · {history.length} sessions · {prizes.length} prize(s) · {inventory.length} ticket(s)</div>
          <div style={{...S.inset,padding:"1px 6px"}}>Auto-Save: ON</div>
        </div>
      </div>

      {/* Modals */}
      {addModal && (
        <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.5)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:1000}}>
          <div style={{...S.panel,width:280}}>
            <TitleBar title="Add New Game"/>
            <div style={{padding:12}}>
              <div style={{fontSize:11,marginBottom:4}}>Game title:</div>
              <input style={{...S.inp,width:"100%",marginBottom:10,boxSizing:"border-box"}} value={newTitle} onChange={e=>setNewTitle(e.target.value)} onKeyDown={e=>e.key==="Enter"&&handleAddGame()} autoFocus placeholder="Enter game name..."/>
              <div style={{fontSize:11,marginBottom:4}}>Platform:</div>
              <div style={{marginBottom:10}}><PlatformSelect value={newPlatform} platforms={platforms} onChange={setNewPlatform} onAdd={addPlatform} style={{width:"100%",boxSizing:"border-box"}}/></div>
              <div style={{fontSize:11,marginBottom:4}}>Starting stage:</div>
              <select value={newStage} onChange={e=>setNewStage(e.target.value)} style={{...S.inp,width:"100%",marginBottom:10,boxSizing:"border-box"}}>{STAGES.filter(s=>s!=="Completed").map(s=><option key={s} value={s}>{s}</option>)}</select>
              <div style={{display:"flex",gap:4,justifyContent:"flex-end"}}>
                <button style={{...S.btn,background:"#90ee90",fontWeight:"bold"}} onClick={handleAddGame}>OK</button>
                <button style={S.btn} onClick={()=>{setAddModal(false);setNewTitle("");setNewStage("Taste");setNewPlatform("PC");}}>Cancel</button>
              </div>
            </div>
          </div>
        </div>
      )}
      {helpModal   && <HelpModal onClose={()=>setHelpModal(false)}/>}
      {backupModal && <BackupModal onClose={()=>setBackupModal(false)} onBackup={handleBackup} onRestore={handleRestore}/>}
      {timerGame   && <TimerModal game={timerGame} onClose={()=>setTimerGame(null)} onLogSession={id=>{logSession(id);setTimerGame(null);}}/>}
    </div>
  );
}