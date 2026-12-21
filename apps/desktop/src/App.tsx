import { useState } from "react";

type Mode = "human" | "agent";
type State = "idle" | "awaiting_approval" | "live" | "paused";

/**
 * Remoq Desktop Shell (Tauri v2 UI)
 * Styled strictly with docs/design/BRAND.md tokens (#09090B void, #22D3EE cyan, #10B981 emerald).
 */
export function DesktopApp() {
  const [mode, setMode] = useState<Mode>("human");
  const [sessionState, setSessionState] = useState<State>("idle");
  const [targetId, setTargetId] = useState("");
  const [clipboardAllowed, setClipboardAllowed] = useState(false);
  const [filesAllowed, setFilesAllowed] = useState(false);

  const localId = "741-902-518";
  const fingerprint = "A3F9-88C2";

  return (
    <main style={{ background: "#09090B", color: "#FAFAFA", minHeight: "100vh", padding: 24, fontFamily: "Inter, system-ui, sans-serif" }}>
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 24 }}>
        <strong style={{ fontSize: 20 }}>Remoq</strong>
        <span style={{ fontFamily: "monospace", fontSize: 12, color: "#A1A1AA" }}>FP: {fingerprint}</span>
      </header>

      <section style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 20 }}>
        <div style={{ background: "#111114", border: "1px solid #27272A", borderRadius: 12, padding: 20 }}>
          <div style={{ fontSize: 11, color: "#A1A1AA", textTransform: "uppercase" }}>Your Remoq ID</div>
          <div style={{ fontFamily: "monospace", fontSize: 28, fontWeight: 600, marginTop: 6 }}>{localId}</div>
          <div style={{ fontSize: 12, color: "#10B981", marginTop: 8 }}>Ready · Password Masking ON</div>
        </div>

        <div style={{ background: "#111114", border: "1px solid #27272A", borderRadius: 12, padding: 20 }}>
          <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
            <button onClick={() => { setMode("human"); setClipboardAllowed(true); }} style={{ padding: "6px 12px", borderRadius: 8, border: "1px solid #27272A", background: mode === "human" ? "#18181C" : "transparent", color: "#FAFAFA" }}>
              Human Mode
            </button>
            <button onClick={() => { setMode("agent"); setClipboardAllowed(false); setFilesAllowed(false); }} style={{ padding: "6px 12px", borderRadius: 8, border: "1px solid #27272A", background: mode === "agent" ? "#18181C" : "transparent", color: "#FAFAFA" }}>
              Agent Mode
            </button>
          </div>
          <input
            value={targetId}
            onChange={(e) => setTargetId(e.target.value)}
            placeholder="Enter 9-digit Remoq ID"
            style={{ width: "100%", padding: 10, borderRadius: 8, border: "1px solid #27272A", background: "#09090B", color: "#FAFAFA", fontFamily: "monospace" }}
          />
          <button
            onClick={() => setSessionState("awaiting_approval")}
            style={{ marginTop: 10, width: "100%", padding: 10, borderRadius: 8, border: "none", background: "#22D3EE", color: "#09090B", fontWeight: 600 }}
          >
            {mode === "agent" ? "Connect as AI Agent" : "Connect to Friend"}
          </button>
        </div>
      </section>

      {sessionState === "awaiting_approval" && (
        <div style={{ background: "#18181C", border: "1px solid #27272A", borderRadius: 12, padding: 20 }}>
          <h2 style={{ margin: "0 0 8px 0" }}>Incoming {mode === "agent" ? "AI Agent" : "Human"} Request</h2>
          <label style={{ display: "flex", justifyContent: "space-between", margin: "8px 0" }}>
            <span>Clipboard Sync</span>
            <input type="checkbox" checked={clipboardAllowed} onChange={(e) => setClipboardAllowed(e.target.checked)} />
          </label>
          <label style={{ display: "flex", justifyContent: "space-between", margin: "8px 0" }}>
            <span>File Transfer</span>
            <input type="checkbox" checked={filesAllowed} onChange={(e) => setFilesAllowed(e.target.checked)} />
          </label>
          <div style={{ display: "flex", gap: 10, marginTop: 14 }}>
            <button onClick={() => setSessionState("idle")} style={{ flex: 1, padding: 10, borderRadius: 8, border: "1px solid #27272A", background: "#09090B", color: "#F43F5E" }}>Reject</button>
            <button onClick={() => setSessionState("live")} style={{ flex: 1, padding: 10, borderRadius: 8, border: "none", background: "#10B981", color: "#09090B", fontWeight: 600 }}>Approve</button>
          </div>
        </div>
      )}

      {(sessionState === "live" || sessionState === "paused") && (
        <div style={{ position: "fixed", top: 14, left: "50%", transform: "translateX(-50%)", background: "rgba(17,17,20,0.92)", border: "1px solid #27272A", borderRadius: 999, padding: "8px 16px", display: "flex", alignItems: "center", gap: 12 }}>
          <span style={{ color: sessionState === "live" ? "#10B981" : "#F59E0B", fontWeight: 600, fontSize: 12 }}>
            ● {sessionState === "live" ? "LIVE" : "PAUSED"}
          </span>
          <button onClick={() => setSessionState(sessionState === "live" ? "paused" : "live")} style={{ fontSize: 12 }}>
            {sessionState === "live" ? "Esc Pause" : "P Resume"}
          </button>
          <button onClick={() => setSessionState("idle")} style={{ color: "#F43F5E", fontSize: 12 }}>× Stop</button>
        </div>
      )}
    </main>
  );
}
