import { useEffect, useState } from "react";
import type { ClueId } from "../content/investigation";
import type { NpcId } from "../content/dialogue";
import type { DialogueView } from "../game/dialogue";

export interface Talk {
  choose(i: number): void;
  present(clue: ClueId | null): void;
  end(): void;
}

const ACCENT: Record<NpcId, string> = {
  custodian: "#9d93b8",
  widow: "#c79a7e",
  elder: "#9fb58a",
  hunter: "#c8a86a",
  child: "#d39a9a",
};
const MOOD = ["Hostile", "Cold", "Wary", "Guarded", "Warm", "Open", "Trusting"];
const CPS = 55; // typewriter characters per second
const reducedMotion =
  typeof matchMedia === "function" &&
  matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Conversation panel: speaker nameplate and mood, typewriter lines (Space or click
 * to finish), the traveller's last words, numbered choices (mouse or 1–5; ones
 * already asked are dimmed), evidence picker. Esc leaves.
 */
export function Dialogue({ view, talk }: { view: DialogueView; talk: Talk }) {
  const full = view.lines.reduce((n, l) => n + l.text.length, 0);
  const [shown, setShown] = useState(reducedMotion ? full : 0);
  const done = shown >= full;

  useEffect(() => {
    if (reducedMotion) return setShown(full);
    setShown(0);
    const start = performance.now();
    const id = setInterval(() => {
      const n = Math.floor(((performance.now() - start) / 1000) * CPS);
      setShown((s) => Math.max(s, n)); // never undo a skip
      if (n >= full) clearInterval(id);
    }, 30);
    return () => clearInterval(id);
  }, [view, full]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.code === "Escape") return talk.end();
      if (!done) {
        if (e.code === "Space" || e.code === "Enter" || /^[1-5]$/.test(e.key))
          setShown(full);
        return;
      }
      const n = Number(e.key);
      if (!view.present && n >= 1 && n <= view.choices.length)
        talk.choose(n - 1);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [view, talk, done, full]);

  const accent = ACCENT[view.npc];
  let budget = shown;
  return (
    <>
      <div style={{ ...bar, top: 0 }} />
      <div style={{ ...bar, bottom: 0 }} />
      <style>{css}</style>
      <div
        className="dlg"
        style={box}
        role="dialog"
        aria-label={`Conversation with ${view.role}`}
        onClick={() => !done && setShown(full)}
      >
        <div
          style={{
            display: "flex",
            alignItems: "baseline",
            gap: 10,
            borderBottom: `1px solid ${accent}55`,
            paddingBottom: 6,
            marginBottom: 8,
          }}
        >
          <span
            style={{
              color: accent,
              fontSize: 15,
              letterSpacing: 2,
              textTransform: "uppercase",
            }}
          >
            {view.role.replace(/^The /, "")}
          </span>
          <span
            style={{ fontSize: 12, opacity: 0.6 }}
            title="How they feel about you"
          >
            {MOOD[view.trust + 3]}
          </span>
          <span style={{ marginLeft: "auto", fontSize: 11, opacity: 0.4 }}>
            placeholder dialogue
          </span>
        </div>
        {view.asked && (
          <p style={{ margin: "0 0 8px", fontStyle: "italic", opacity: 0.6 }}>
            “{view.asked}”
          </p>
        )}
        <div aria-live="polite">
          {view.lines.map((l, i) => {
            const visible = l.text.slice(0, Math.max(0, budget));
            budget -= l.text.length;
            return (
              <p
                key={i}
                style={{
                  margin: "4px 0",
                  minHeight: "1.4em",
                  lineHeight: 1.45,
                  fontStyle: l.who === "You" ? "italic" : "normal",
                }}
              >
                {l.who === "You" && (
                  <span style={{ opacity: 0.55 }}>You: </span>
                )}
                {visible}
                <span style={{ visibility: "hidden" }}>
                  {l.text.slice(visible.length)}
                </span>
              </p>
            );
          })}
        </div>
        {!done ? (
          <div
            style={{
              fontSize: 12,
              opacity: 0.45,
              marginTop: 8,
              textAlign: "right",
            }}
          >
            Space to continue
          </div>
        ) : view.present ? (
          <div className="dlg-in">
            <div style={{ fontSize: 13, opacity: 0.7, margin: "8px 0 6px" }}>
              Present which clue?
            </div>
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                gap: 6,
                maxHeight: 180,
                overflowY: "auto",
              }}
            >
              {view.present.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className="dlg-chip"
                  style={chip}
                  onClick={() => talk.present(c.id)}
                >
                  {c.title}
                </button>
              ))}
              <button
                type="button"
                className="dlg-chip"
                style={{ ...chip, opacity: 0.7 }}
                onClick={() => talk.present(null)}
              >
                Never mind
              </button>
            </div>
          </div>
        ) : (
          <ol
            className="dlg-in"
            style={{ margin: "10px 0 0", padding: 0, listStyle: "none" }}
          >
            {view.choices.map((c, i) => {
              const evidence = c.startsWith("[");
              return (
                <li key={c + i}>
                  <button
                    type="button"
                    className="dlg-choice"
                    style={{
                      ...choice,
                      opacity: view.seen[i] ? 0.5 : 1,
                      color: evidence ? "#e0c27a" : "#e8e4da",
                      ["--accent" as string]: accent,
                    }}
                    onClick={() => talk.choose(i)}
                  >
                    <kbd style={num}>{i + 1}</kbd>
                    {evidence ? c.slice(1, -1) : c}
                  </button>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </>
  );
}

const css = `
.dlg { animation: dlg-rise .25s ease-out; }
.dlg-in { animation: dlg-fade .2s ease-out; }
.dlg-choice:hover, .dlg-choice:focus-visible { background: rgba(255,255,255,0.07); border-left-color: var(--accent); outline: none; }
.dlg-chip:hover { background: rgba(255,255,255,0.16); }
@keyframes dlg-rise { from { opacity: 0; transform: translate(-50%, 12px); } }
@keyframes dlg-fade { from { opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .dlg, .dlg-in { animation: none; } }
`;
const bar: React.CSSProperties = {
  position: "absolute",
  left: 0,
  right: 0,
  height: "9vh",
  background: "rgba(0,0,0,0.85)",
  zIndex: 11,
  pointerEvents: "none",
};
const box: React.CSSProperties = {
  position: "absolute",
  left: "50%",
  bottom: "calc(9vh + 12px)",
  transform: "translateX(-50%)",
  width: "min(680px, 92%)",
  padding: "14px 22px 16px",
  color: "#e8e4da",
  font: "18px Georgia, serif",
  background: "linear-gradient(rgba(14,16,22,0.88), rgba(8,9,13,0.94))",
  border: "1px solid rgba(232,228,218,0.15)",
  boxShadow: "0 8px 30px rgba(0,0,0,0.5)",
  zIndex: 12,
};
const choice: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 10,
  width: "100%",
  textAlign: "left",
  padding: "6px 8px",
  border: 0,
  borderLeft: "2px solid transparent",
  background: "none",
  font: "16px Georgia, serif",
  cursor: "pointer",
  transition: "background .12s",
};
const num: React.CSSProperties = {
  minWidth: 18,
  padding: "0 4px",
  fontSize: 12,
  textAlign: "center",
  border: "1px solid rgba(232,228,218,0.35)",
  borderRadius: 3,
  opacity: 0.75,
};
const chip: React.CSSProperties = {
  padding: "4px 10px",
  font: "14px Georgia, serif",
  color: "#e8e4da",
  background: "rgba(255,255,255,0.08)",
  border: "1px solid rgba(232,228,218,0.35)",
  cursor: "pointer",
};
