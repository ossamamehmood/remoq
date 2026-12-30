import type { Session } from "./session";

// A viewer sends only events targeted at its focused video, never page-wide keystrokes.
export function attachViewer(video: HTMLVideoElement, session: Session, agent = false) {
  const guard = new AbortController(),
    options = { signal: guard.signal };
  const held = new Map<string, string>();
  const send = (event: object) => session.transmit(event);
  const mods=(e:KeyboardEvent)=>Number(e.shiftKey)|Number(e.ctrlKey)<<1|Number(e.altKey)<<2|Number(e.metaKey)<<3;
  let frame = 0;
  let latest: PointerEvent | undefined;
  let receivedAt = 0;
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
      if (e.isPrimary === false) return;
      const pos = point(e);
      if (!pos) return;
      cancelMove();
      video.focus({ preventScroll: true });
      video.setPointerCapture(e.pointerId);
      // A local marker shows the requested location, never a remote success.
      const dot=document.createElement("span");
      dot.className="requested-click";
      dot.setAttribute("aria-hidden","true");
      dot.style.left=e.clientX+"px";
      dot.style.top=e.clientY+"px";
      video.closest(".connect")?.appendChild(dot);
      setTimeout(()=>dot.remove(),220);
      send({ op: "button", down: true, button: e.button, ...pos });
    },
    options,
  );
  video.addEventListener(
    "pointerup",
    (e) => {
      if (e.isPrimary === false) return;
      const pos = point(e);
      cancelMove();
      if (!pos) return reset();
      send({ op: "button", down: false, button: e.button, ...pos });
    },
    options,
  );
  video.addEventListener("pointercancel", reset, options);
  // Send the first move immediately, then coalesce bursts to their latest position.
  // Buttons and wheel events carry their own coordinates and take precedence.
  function flush() {
    frame = 0;
    if (!latest) return;
    // Don't replay a stale hover after congestion or a background tab resumes.
    if (performance.now() - receivedAt > 250) return cancelMove();
    if (session.movePending()) {
      frame = requestAnimationFrame(flush);
      return;
    }
    const pos = point(latest);
    latest = undefined;
    if (!pos) return;
    send({ op: "move", ...pos });
  }
  video.addEventListener("pointermove", (e) => {
    if (e.isPrimary === false) return;
    latest = e;
    receivedAt = performance.now();
    // Keep the first hover immediate. Batch synthetic bursts until the next
    // paint without delaying drag, click, wheel or keyboard events.
    if (agent && !e.buttons && frame) return;
    if (!session.movePending()) {
      if (frame) cancelAnimationFrame(frame);
      flush();
      if (agent && !e.buttons && !frame) frame = requestAnimationFrame(flush);
    } else if (!frame) {
      // Do not let stale movement queue ahead of keys and clicks.
      frame = requestAnimationFrame(flush);
    }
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
      const code = e.code || e.key;
      if (held.has(code)) return;
      // Browser automation may send a shifted character without Shift events.
      // Keep the exact text for Windows and a physical key for shortcuts.
      const shifted = "!@#$%^&*()_+{}|:\"<>?~";
      const base = "1234567890-=[]\\;',./`";
      const printable = Array.from(e.key).length === 1 && !e.ctrlKey && !e.altKey;
      const heldShift = Array.from(held.values()).includes("Shift");
      let glyph = printable ? e.key : undefined;
      // Some automation drivers supply the unmodified US key plus a Shift
      // modifier. Preserve an already shifted glyph and Caps Lock inversion.
      if (glyph && (e.shiftKey || (!session.hasReceipts && heldShift))) {
        if (/^[a-z]$/.test(glyph) && !e.getModifierState("CapsLock"))
          glyph = glyph.toUpperCase();
        else if (base.includes(glyph)) glyph = shifted[base.indexOf(glyph)];
      }
      const index = glyph ? shifted.indexOf(glyph) : -1;
      const key = index >= 0 ? base[index] :
        /^[A-Z]$/.test(e.key) ? e.key.toLowerCase() : e.key;
      if(session.hasReceipts && !glyph && !/^(Enter|Tab|Backspace|Delete|Home|End|PageUp|PageDown|ArrowUp|ArrowDown|ArrowLeft|ArrowRight|Shift|Control|Alt)$/.test(key) && key.length!==1)return;
      if (!session.hasReceipts && glyph && key !== glyph && !heldShift) {
        send({op:"key",key:"Shift",down:true});
        send({op:"key",key,glyph,down:true});
        send({op:"key",key,down:false});
        send({op:"key",key:"Shift",down:false});
        return;
      }
      held.set(code, key);
      send({ op: "key", key, glyph, down: true, mods:mods(e) });
    },
    options,
  );
  video.addEventListener(
    "keyup",
    (e) => {
      const key = held.get(e.code || e.key);
      if (key) {
        held.delete(e.code || e.key);
        send({ op: "key", key, down: false, mods:mods(e)&7 });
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
