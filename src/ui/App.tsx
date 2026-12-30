import { useEffect, useRef, useState } from "react";
import type { GameFacts } from "../content/facts";
import type { Facts } from "../game/facts";
import type { GameApi } from "../game/runtime";
import { useStore } from "./bind";
import { Notebook } from "./Notebook";
import type { Saves } from "./SaveMenu";
import { Menu } from "./Menu";
import { Dialogue, type Talk } from "./Dialogue";
import { Puzzle, type Puzzles } from "./Puzzle";
import { Epilogue } from "./Epilogue";
import type { SettingsStore } from "../game/settings";

export function App({
  game,
  facts,
  saves,
  talk,
  puzzles,
  settings,
  intro,
}: {
  /** Opening flight (new game only); shows text lines through the callback. */
  intro?: (showLine: (line: string | null) => void) => Promise<void>;
  game: GameApi;
  facts: Facts<GameFacts>;
  saves: Saves;
  talk: Talk;
  puzzles: Puzzles;
  settings: SettingsStore;
}) {
  const container = useRef<HTMLDivElement>(null);
  const [look, setLook] = useState({ textScale: 1, highContrast: false });
  useEffect(
    () =>
      settings.watch((s) =>
        setLook({ textScale: s.textScale, highContrast: s.highContrast }),
      ),
    [settings],
  );
  const {
    mode,
    loading,
    error,
    issues,
    prompt,
    panel,
    notice,
    dialogue,
    bark,
    strain,
    puzzle,
    epilogue,
    vitals,
  } = useStore(game.hud);
  const [shownBark, setShownBark] = useState<string | null>(null);
  const [shownNotice, setShownNotice] = useState<string | null>(null);
  const [cinematicPlaying, setCinematicPlaying] = useState(false);
  const [cinematicDone, setCinematicDone] = useState(false);
  const [introLine, setIntroLine] = useState<string | null>(null);

  useEffect(() => game.mount(container.current!), [game]);
  useEffect(() => {
    if (!notice) return;
    setShownNotice(notice.text);
    const t = setTimeout(() => setShownNotice(null), 3500);
    return () => clearTimeout(t);
  }, [notice]);
  useEffect(() => {
    if (!bark) return;
    setShownBark(bark.text);
    const t = setTimeout(() => setShownBark(null), 3200);
    return () => clearTimeout(t);
  }, [bark]);
  const notebook = mode === "journal" || mode === "board";

  return (
    <div style={{ position: "relative", width: "100%", height: "100%" }}>
      <div ref={container} style={{ position: "absolute", inset: 0 }} />
      {/* UI layer: text scale and contrast settings apply to it, not the 3D view. */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          pointerEvents: mode === "explore" ? "none" : "auto",
          zoom: look.textScale,
          filter: look.highContrast
            ? "contrast(1.35) brightness(1.1)"
            : undefined,
        }}
      >
        {error ? (
          <div role="alert" style={{ ...overlay, cursor: "default" }}>
            <span style={{ fontSize: 22 }}>Something went wrong</span>
            <span style={{ opacity: 0.8, maxWidth: 520, textAlign: "center" }}>
              {error}
            </span>
            <button type="button" onClick={() => game.retry()} style={button}>
              Try again
            </button>
          </div>
        ) : loading ? (
          <div aria-live="polite" style={{ ...overlay, cursor: "progress" }}>
            <span style={{ fontSize: 28, letterSpacing: 2 }}>AETHRA</span>
            <span style={{ opacity: 0.8 }}>{loading}</span>
          </div>
        ) : (
          (mode === "start" || mode === "paused") && !cinematicPlaying && (
            <Menu
              mode={mode}
              onBegin={async () => {
                const first = mode === "start" && !cinematicDone && intro;
                game.begin(); // pointer lock needs this click
                if (!first) return;
                setCinematicPlaying(true);
                try {
                  await intro(setIntroLine);
                } finally {
                  setCinematicDone(true);
                  setCinematicPlaying(false);
                }
              }}
              saves={saves}
              settings={settings}
            />
          )
        )}
        {cinematicPlaying && (
          <div style={introStyle} aria-live="polite">
            <p key={introLine ?? ""} style={introLineStyle}>{introLine}</p>
            <span style={{ fontSize: 12, opacity: 0.55 }}>Space to skip</span>
          </div>
        )}
        {mode === "explore" && !panel && !cinematicPlaying && (
          <dl style={controls} aria-label="Controls">
            {CONTROLS.map(([k, v]) => (
              <div key={k} style={{ display: "contents" }}>
                <dt style={{ textAlign: "right" }}>
                  <kbd style={kbd}>{k}</kbd>
                </dt>
                <dd style={{ margin: 0 }}>{v}</dd>
              </div>
            ))}
          </dl>
        )}
        {mode === "explore" && prompt && !panel && (
          <div style={promptStyle} aria-live="polite">
            <kbd style={kbd}>{prompt.key}</kbd> {prompt.verb} {prompt.label}
          </div>
        )}
        {panel?.kind === "inspect" && (
          <>
            <div style={vignette} />
            <div style={caption} aria-live="polite">
              <strong style={{ fontWeight: "normal", fontSize: 19 }}>
                {panel.title}
              </strong>
              <span>{panel.text}</span>
              <span style={hint}>Mouse to look around · E to close</span>
            </div>
          </>
        )}
        {panel?.kind === "read" && (
          <div
            style={{
              ...overlay,
              cursor: "default",
              background: "rgba(10,12,18,0.72)",
            }}
          >
            <article style={paper} aria-label={panel.title}>
              <h2
                style={{
                  margin: "0 0 14px",
                  fontWeight: "normal",
                  fontSize: 22,
                }}
              >
                {panel.title}
              </h2>
              <p style={{ margin: 0, lineHeight: 1.6 }}>{panel.text}</p>
            </article>
            <span style={hint}>E to close</span>
          </div>
        )}
        {vitals && mode === "explore" && (
          <div
            style={{
              position: "absolute",
              left: 18,
              bottom: 18,
              width: 180,
              display: "flex",
              flexDirection: "column",
              gap: 5,
            }}
            aria-label="Health and stamina"
          >
            <Bar value={vitals.health} color="#b8574c" label="Health" />
            <Bar value={vitals.stamina} color="#c9b77a" label="Stamina" />
          </div>
        )}
        {strain > 50 && (
          <div
            aria-hidden
            style={{
              ...vignette,
              opacity: Math.min(1, (strain - 50) / 40),
              background:
                "radial-gradient(ellipse at center, transparent 30%, rgba(30,40,60,0.85) 100%)",
            }}
          />
        )}
        {mode === "puzzle" && puzzle && (
          <Puzzle kind={puzzle} facts={facts} puzzles={puzzles} />
        )}
        {mode === "epilogue" && epilogue && (
          <Epilogue
            epilogue={epilogue}
            onWalk={() => {
              game.showEpilogue(null);
              game.closePanel();
            }}
            onRestart={() => {
              sessionStorage.clear();
              location.reload();
            }}
          />
        )}
        {mode === "dialogue" && dialogue && (
          <Dialogue view={dialogue} talk={talk} />
        )}
        {mode === "explore" && shownBark && !panel && (
          <div
            style={{ ...promptStyle, bottom: "26%", fontStyle: "italic" }}
            aria-live="polite"
          >
            {shownBark}
          </div>
        )}
        {notebook && (
          <Notebook
            panel={mode as "journal" | "board"}
            facts={facts}
            onSwitch={(p) => game.openPanel(p)}
            onClose={() => game.closePanel()}
          />
        )}
        {shownNotice && (
          <div style={noticeStyle} role="status">
            {shownNotice}
          </div>
        )}
        {import.meta.env.DEV && issues.length > 0 && (
          <ol style={issuePanel} aria-label="Level problems">
            {issues.map((line) => (
              <li
                key={line}
                style={{
                  color: line.startsWith("[error]") ? "#ff8a80" : "#ffd180",
                }}
              >
                {line}
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}

function Bar({
  value,
  color,
  label,
}: {
  value: number;
  color: string;
  label: string;
}) {
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuenow={Math.round(value * 100)}
      aria-valuemin={0}
      aria-valuemax={100}
      style={{
        height: 7,
        background: "rgba(10,12,18,0.6)",
        border: "1px solid rgba(232,228,218,0.25)",
      }}
    >
      <div
        style={{
          width: `${value * 100}%`,
          height: "100%",
          background: color,
          transition: "width 0.15s",
        }}
      />
    </div>
  );
}

const overlay: React.CSSProperties = {
  position: "absolute",
  inset: 0,
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  justifyContent: "center",
  gap: 12,
  border: 0,
  cursor: "pointer",
  color: "#e8e4da",
  font: "16px Georgia, serif",
  background: "rgba(10, 12, 18, 0.6)",
};

const button: React.CSSProperties = {
  font: "15px Georgia, serif",
  padding: "8px 18px",
  color: "#e8e4da",
  background: "rgba(255,255,255,0.08)",
  border: "1px solid rgba(232,228,218,0.4)",
  cursor: "pointer",
};

const issuePanel: React.CSSProperties = {
  position: "absolute",
  left: 8,
  bottom: 8,
  maxWidth: "60%",
  maxHeight: "40%",
  overflow: "auto",
  margin: 0,
  padding: "8px 8px 8px 28px",
  font: "11px/1.4 ui-monospace, monospace",
  background: "rgba(10,12,16,0.85)",
  zIndex: 20,
};

const promptStyle: React.CSSProperties = {
  position: "absolute",
  left: "50%",
  bottom: "18%",
  transform: "translateX(-50%)",
  padding: "6px 14px",
  color: "#e8e4da",
  font: "15px Georgia, serif",
  background: "rgba(10, 12, 18, 0.55)",
  borderRadius: 3,
  pointerEvents: "none",
};

const kbd: React.CSSProperties = {
  display: "inline-block",
  minWidth: 18,
  padding: "0 5px",
  marginRight: 6,
  border: "1px solid rgba(232,228,218,0.6)",
  borderRadius: 3,
  font: "13px ui-monospace, monospace",
  textAlign: "center",
};

const vignette: React.CSSProperties = {
  position: "absolute",
  inset: 0,
  pointerEvents: "none",
  background:
    "radial-gradient(ellipse at center, transparent 35%, rgba(5,6,9,0.75) 100%)",
};

const caption: React.CSSProperties = {
  position: "absolute",
  left: "50%",
  bottom: "8%",
  transform: "translateX(-50%)",
  width: "min(560px, 90%)",
  display: "flex",
  flexDirection: "column",
  gap: 6,
  padding: "14px 18px",
  color: "#e8e4da",
  font: "16px Georgia, serif",
  background: "rgba(10, 12, 18, 0.7)",
  pointerEvents: "none",
};

const paper: React.CSSProperties = {
  width: "min(520px, 88%)",
  maxHeight: "70%",
  overflowY: "auto",
  padding: "28px 32px",
  color: "#2b2620",
  font: "17px Georgia, serif",
  background: "#e9e1cf",
  boxShadow: "0 10px 40px rgba(0,0,0,0.5)",
};

const noticeStyle: React.CSSProperties = {
  position: "absolute",
  top: 18,
  left: "50%",
  transform: "translateX(-50%)",
  padding: "7px 16px",
  color: "#e8e4da",
  font: "15px Georgia, serif",
  background: "rgba(10, 12, 18, 0.7)",
  borderRadius: 3,
  pointerEvents: "none",
  zIndex: 15,
};

const CONTROLS: [string, string][] = [
  ["WASD", "Move"],
  ["Shift", "Run"],
  ["E", "Interact / talk"],
  ["F", "Lantern"],
  ["Q", "Echo (hold)"],
  ["J", "Journal"],
  ["B", "Evidence board"],
  ["LMB / RMB", "Light / heavy strike"],
  ["Space", "Dodge"],
  ["V", "First / third person"],
  ["K", "Finish mission (skip)"],
  ["Esc", "Pause"],
  ["Pad", "Sticks · A talk · B dodge · X/Y strike · ↑ view"],
];

const controls: React.CSSProperties = {
  position: "absolute",
  top: 14,
  right: 14,
  margin: 0,
  display: "grid",
  gridTemplateColumns: "auto auto",
  gap: "3px 8px",
  alignItems: "center",
  padding: "8px 10px",
  font: "12px Georgia, serif",
  color: "#e8e4da",
  background: "rgba(10,12,18,0.45)",
  opacity: 0.75,
  pointerEvents: "none",
};

const hint: React.CSSProperties = {
  opacity: 0.6,
  fontSize: 13,
  color: "#e8e4da",
};

const introStyle: React.CSSProperties = {
  position: "absolute", left: 0, right: 0, bottom: "12%", display: "flex", flexDirection: "column",
  alignItems: "center", gap: 14, color: "#ece6da", font: "20px Georgia, serif", textShadow: "0 1px 8px rgba(0,0,0,0.8)",
  pointerEvents: "none", zIndex: 20,
};
const introLineStyle: React.CSSProperties = {
  margin: 0, maxWidth: "min(760px, 86%)", textAlign: "center", lineHeight: 1.5, minHeight: "3em",
  animation: "introFade 1.6s ease-out",
};
