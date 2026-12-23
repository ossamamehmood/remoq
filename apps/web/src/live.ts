import type { Session } from "./session";

// A viewer sends only events targeted at its focused video, never page-wide keystrokes.
export function attachViewer(video: HTMLVideoElement, session: Session) {
  const guard = new AbortController(),
    options = { signal: guard.signal };
  const held = new Map<string, string>();
  const send = (event: object) => session.transmit(event);
  let frame = 0;
  let latest: PointerEvent | undefined;
  function cancelMove() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    latest = undefined;
  }
  const reset = () => {
    cancelMove();
    held.clear();
    send({ op: "reset" });
  };
  const point = (e: MouseEvent) => {
    const r = video.getBoundingClientRect(),
      ratio = video.videoWidth / video.videoHeight;
    const w = Math.min(r.width, r.height * ratio),
      h = w / ratio;
    const u = (e.clientX - r.left - (r.width - w) / 2) / w,
      v = (e.clientY - r.top - (r.height - h) / 2) / h;
    return u >= 0 && v >= 0 && u < 1 && v < 1 ? { u, v } : null;
  };
  video.addEventListener("contextmenu", (e) => e.preventDefault(), options);
  video.addEventListener(
    "pointerdown",
    (e) => {
      const pos = point(e);
      if (!pos) return;
      cancelMove();
      video.focus({ preventScroll: true });
      video.setPointerCapture(e.pointerId);
      send({ op: "button", down: true, button: e.button, ...pos });
    },
    options,
  );
  video.addEventListener(
    "pointerup",
    (e) => {
      const pos = point(e);
      cancelMove();
      if (!pos) return reset();
      send({ op: "button", down: false, button: e.button, ...pos });
    },
    options,
  );
  video.addEventListener("pointercancel", reset, options);
  // Keep only the newest sample and read layout once per rendered frame.
  // Buttons and wheel events carry their own coordinates and take precedence.
  let last = -Infinity;
  function flush(now: number) {
    frame = 0;
    if (!latest) return;
    if (now - last < 11) {
      frame = requestAnimationFrame(flush);
      return;
    }
    const pos = point(latest);
    latest = undefined;
    if (!pos) return;
    last = now;
    send({ op: "move", ...pos });
  }
  video.addEventListener("pointermove", (e) => {
    latest = e;
    if (!frame) frame = requestAnimationFrame(flush);
  }, options);
  video.addEventListener(
    "wheel",
    (e) => {
      const pos = point(e);
      if (!pos || !e.deltaY) return;
      cancelMove();
      e.preventDefault();
      send({ op: "wheel", dy: Math.sign(e.deltaY), ...pos });
    },
    { ...options, passive: false },
  );
  video.addEventListener(
    "keydown",
    (e) => {
      if (
        e.metaKey ||
        e.isComposing ||
        (e.ctrlKey && e.shiftKey && e.code === "KeyX")
      )
        return;
      if (e.key === "Escape") {
        video.blur();
        return;
      }
      e.preventDefault();
      if (!held.has(e.code)) {
        // Automation can send "R" without a physical Shift key. Preserve
        // shortcuts and synthesize Shift only for an unmodified capital.
        if (/^[A-Z]$/.test(e.key) && !e.ctrlKey && !e.altKey &&
            !Array.from(held.values()).includes("Shift")) {
          send({op:"key",key:"Shift",down:true});
          send({op:"key",key:e.key.toLowerCase(),down:true});
          send({op:"key",key:e.key.toLowerCase(),down:false});
          send({op:"key",key:"Shift",down:false});
          return;
        }
        const key = e.shiftKey && /^[A-Z]$/.test(e.key) ? e.key.toLowerCase() : e.key;
        held.set(e.code, key);
        send({ op: "key", key, down: true });
      }
    },
    options,
  );
  video.addEventListener(
    "keyup",
    (e) => {
      const key = held.get(e.code);
      if (key) {
        held.delete(e.code);
        send({ op: "key", key, down: false });
      }
    },
    options,
  );
  video.addEventListener("blur", reset, options);
  window.addEventListener("blur", reset, options);
  return () => {
    guard.abort();
    reset();
  };
}
