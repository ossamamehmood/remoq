import React from "react";
import {
  AbsoluteFill,
  Composition,
  registerRoot,
  useCurrentFrame,
  interpolate,
} from "remotion";
import "@fontsource-variable/geist";
import "@fontsource-variable/geist-mono";
const lime = "#bcff55",
  ink = "#0c0e10";
const ease = (x) => 1 - (1 - Math.min(1, Math.max(0, x))) ** 4;
const mono = {
  fontFamily: "Geist Mono Variable",
  letterSpacing: 2,
  fontSize: 18,
};
function Coil({ f }) {
  return (
    <svg viewBox="-430 -430 860 860" width="850" height="850">
      {Array.from({ length: 95 }, (_, i) => {
        const a = (i / 95) * Math.PI * 2 + f * 0.013,
          r = 202 + 38 * Math.cos(a * 3 - f * 0.023);
        return (
          <ellipse
            key={i}
            cx={r * Math.cos(a)}
            cy={r * Math.sin(a)}
            rx={115 + 41 * Math.sin(2 * a + f * 0.025)}
            ry={68 + 28 * Math.cos(a * 3)}
            fill={ink}
            stroke={lime}
            strokeWidth="2.1"
            transform={
              "rotate(" +
              ((a * 180) / Math.PI + f * 0.36) +
              " " +
              r * Math.cos(a) +
              " " +
              r * Math.sin(a) +
              ")"
            }
          />
        );
      })}
    </svg>
  );
}
function Film() {
  const f = useCurrentFrame(),
    s = Math.floor(f / 120),
    t = f % 120,
    enter = ease(t / 21),
    leave = ease((t - 106) / 14);
  const words = [
    "Your desktop.",
    "An agent asks.",
    "You decide.",
    "One action.",
    "Your rules.",
    "Remoq",
  ];
  const lines = [
    "Within reach.",
    "A click at (480, 320).",
    "Review every request.",
    "One approval.",
    "Disconnect at any time.",
    "Your desktop. Your call.",
  ];
  const dark = s !== 2 && s !== 4;
  return (
    <AbsoluteFill
      style={{
        background: dark ? ink : lime,
        color: dark ? "#fafbf6" : ink,
        fontFamily: "Geist Variable",
        overflow: "hidden",
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: "0",
          backgroundImage: "radial-gradient(currentColor 1px,transparent 1px)",
          backgroundSize: "32px 32px",
          opacity: 0.12,
        }}
      />
      <div
        style={{
          position: "absolute",
          top: 40,
          left: 55,
          right: 55,
          display: "flex",
          justifyContent: "space-between",
          ...mono,
        }}
      >
        <b>◩　Remoq</b>
        <span>0{s + 1}　/　06</span>
      </div>
      <div
        style={{
          position: "absolute",
          left: 65,
          top: 245,
          transform: "translateY(" + ((1 - enter) * 65 - leave * 50) + "px)",
          opacity: enter - leave,
        }}
      >
        <div style={{ fontSize: 86, fontWeight: 550, letterSpacing: -6 }}>
          {words[s]}
        </div>
        <div
          style={{
            fontSize: 32,
            letterSpacing: -1,
            opacity: ease((t - 12) / 20),
            marginTop: 10,
          }}
        >
          {lines[s]}
        </div>
      </div>
      <div
        style={{
          position: "absolute",
          left: 485,
          top: -65,
          transform:
            "scale(" +
            (s === 0 || s === 5 ? 1 : 0.81) +
            ") rotate(" +
            f * 0.12 +
            "deg)",
          opacity: s === 0 || s === 5 ? 1 : 0.24,
        }}
      >
        <Coil f={f} />
      </div>
      {s > 0 && s < 5 && (
        <div
          style={{
            position: "absolute",
            left: 686,
            top: 186,
            width: 510,
            background: ink,
            color: "white",
            padding: 34,
            border: "2px solid #343839",
            borderRadius: 22,
            boxShadow: "0 30px 80px #0004",
            transform:
              "translateX(" +
              ((1 - enter) * 130 - leave * 80) +
              "px) rotate(" +
              (1 - enter) * 6 +
              "deg)",
            opacity: enter - leave,
          }}
        >
          <div style={{ ...mono, color: lime }}>◩　LOCAL MCP</div>
          <div
            style={{ fontSize: 36, letterSpacing: -1.5, margin: "32px 0 16px" }}
          >
            {
              [
                "",
                "Review request",
                "Allow this click?",
                t > 54 ? "Click sent" : "Approved once",
                t > 55 ? "Disconnected" : "Session active",
              ][s]
            }
          </div>
          <div style={{ fontSize: 21, color: "#bcc1c5", minHeight: 65 }}>
            {
              [
                "",
                "Single left click · 480, 320",
                "Check the target before continuing.",
                "New actions need fresh approval.",
                t > 55
                  ? "Connect again to continue."
                  : "Ten-minute session limit.",
              ][s]
            }
          </div>
          <div style={{ display: "flex", gap: 14 }}>
            {(s < 3
              ? ["Deny", "Allow once"]
              : [s === 3 ? "Done" : t > 55 ? "Closed" : "Disconnect"]
            ).map((a, i) => (
              <div
                key={a}
                style={{
                  background: i === 1 || s > 2 ? lime : "#2a2d31",
                  color: i === 1 || s > 2 ? ink : "white",
                  padding: "15px 28px",
                  fontSize: 21,
                  borderRadius: 8,
                  transform:
                    "scale(" +
                    (1 - 0.08 * Math.exp(-((t - 56) ** 2) / 12)) +
                    ")",
                }}
              >
                {a}
              </div>
            ))}
          </div>
          {(s === 2 || s === 4) && (
            <svg
              width="50"
              height="58"
              viewBox="0 0 50 58"
              style={{
                position: "absolute",
                top: 273 + 100 * (1 - ease((t - 20) / 36)),
                left: (s === 2 ? 280 : 160) + 100 * (1 - ease((t - 20) / 36)),
              }}
            >
              <path
                d="M3 3L44 32H27L36 49L25 54L17 36L3 48Z"
                fill="white"
                stroke="black"
                strokeWidth="3"
              />
            </svg>
          )}
        </div>
      )}
      <div
        style={{
          position: "absolute",
          bottom: 36,
          left: 55,
          right: 55,
          display: "flex",
          gap: 10,
        }}
      >
        {words.map((_, i) => (
          <div
            key={i}
            style={{
              height: 3,
              flex: 1,
              background: dark ? "#343839" : "#0003",
            }}
          >
            <div
              style={{
                height: 3,
                width: Math.min(100, Math.max(0, (f - i * 120) / 1.2)) + "%",
                background: dark ? lime : ink,
              }}
            />
          </div>
        ))}
      </div>
    </AbsoluteFill>
  );
}
registerRoot(() => (
  <Composition
    id="Launch"
    component={Film}
    fps={24}
    durationInFrames={720}
    width={1280}
    height={720}
  />
));
