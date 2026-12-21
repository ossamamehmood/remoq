#!/usr/bin/env python3
"""
Remoq Evergreen Launch Film Generator
Produces:
  - apps/web/public/film/remoq-launch.mp4 (1280x720, 30fps, H.264 + AAC soundtrack)
  - apps/web/public/film/poster.png
  - assets/remoq-film-highlight.webp (animated README preview)

STRICT EVERGREEN RULES: NO dates, NO URLs, NO version numbers anywhere in the frames.
"""

import math
import os
import subprocess
import wave
import numpy as np
from PIL import Image, ImageDraw, ImageFont

W, H = 1280, 720
FPS = 30
DURATION = 26.0
TOTAL_FRAMES = int(FPS * DURATION)

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
OUT_MP4 = os.path.join(ROOT, "apps", "web", "public", "film", "remoq-launch.mp4")
OUT_POSTER = os.path.join(ROOT, "apps", "web", "public", "film", "poster.png")
OUT_WEBP = os.path.join(ROOT, "assets", "remoq-film-highlight.webp")
TMP_WAV = os.path.join(ROOT, "video", "soundtrack.wav")

os.makedirs(os.path.dirname(OUT_MP4), exist_ok=True)
os.makedirs(os.path.dirname(OUT_WEBP), exist_ok=True)

# Colors from docs/design/BRAND.md
VOID = (9, 9, 11)
SURFACE = (17, 17, 20)
ELEVATED = (24, 24, 28)
LINE = (39, 39, 42)
WHITE = (250, 250, 250)
MUTED = (161, 161, 170)
CYAN = (34, 211, 238)
EMERALD = (16, 185, 129)
AMBER = (245, 158, 11)
ROSE = (244, 63, 94)

FONT_BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
FONT_REG = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
FONT_MONO = "/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf"


def font(path, size):
    return ImageFont.truetype(path, size)


F_HERO = font(FONT_BOLD, 68)
F_TITLE = font(FONT_BOLD, 50)
F_SUB = font(FONT_REG, 26)
F_CARD_T = font(FONT_BOLD, 28)
F_CARD_B = font(FONT_REG, 20)
F_MONO = font(FONT_MONO, 22)
F_SMALL = font(FONT_REG, 18)


def ease_out(t):
    t = max(0.0, min(1.0, t))
    return 1.0 - (1.0 - t) ** 3


def lerp_col(a, b, t):
    t = max(0.0, min(1.0, t))
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


def draw_centered_text(draw, y, text, fnt, fill, offset_y=0):
    bbox = draw.textbbox((0, 0), text, font=fnt)
    tw = bbox[2] - bbox[0]
    draw.text(((W - tw) // 2, int(y + offset_y)), text, font=fnt, fill=fill)


def draw_logo_mark(draw, cx, cy, size, alpha=1.0):
    r = size // 2
    col_border = lerp_col(VOID, LINE, alpha)
    col_ring = lerp_col(VOID, WHITE, alpha)
    col_tail = lerp_col(VOID, CYAN, alpha)
    draw.rounded_rectangle([cx - r, cy - r, cx + r, cy + r], radius=size // 4, fill=SURFACE, outline=col_border, width=3)
    rr = int(size * 0.24)
    draw.ellipse([cx - rr - 3, cy - rr - 3, cx + rr - 3, cy + rr - 3], outline=col_ring, width=max(4, size // 12))
    draw.line([cx + rr * 0.45, cy + rr * 0.45, cx + r * 0.62, cy + r * 0.62], fill=col_tail, width=max(5, size // 11))


def draw_bg_grid(draw, t):
    # Subtle animated precision grid
    step = 64
    shift = int((t * 14) % step)
    for x in range(0, W + step, step):
        draw.line([(x, 0), (x, H)], fill=(18, 18, 22), width=1)
    for y in range(-step, H + step, step):
        draw.line([(0, y + shift), (W, y + shift)], fill=(18, 18, 22), width=1)


def render_frame(idx):
    t = idx / FPS
    img = Image.new("RGB", (W, H), VOID)
    draw = ImageDraw.Draw(img)
    draw_bg_grid(draw, t)

    # Top glowing ambient bar
    glow_w = int(W * (0.35 + 0.1 * math.sin(t * 1.4)))
    gx0 = (W - glow_w) // 2
    draw.line([(gx0, 0), (gx0 + glow_w, 0)], fill=CYAN, width=4)

    # ACT 1: HOOK (0 - 5s)
    if t < 5.0:
        p = ease_out(t / 0.7)
        p2 = ease_out((t - 1.6) / 0.7)
        c1 = lerp_col(VOID, WHITE, p)
        c2 = lerp_col(VOID, MUTED, p2)
        draw_centered_text(draw, 255, "Remote desktop shouldn't hang.", F_TITLE, c1, (1 - p) * 26)
        if t > 1.5:
            draw_centered_text(draw, 340, "And AI agents shouldn't live inside your PC.", F_SUB, c2, (1 - p2) * 20)
        # Subtle slow pulse line
        lx = int(W * 0.3 + W * 0.4 * ((t % 2.0) / 2.0))
        draw.rounded_rectangle([W * 0.3, 420, W * 0.7, 424], radius=2, fill=LINE)
        draw.rounded_rectangle([W * 0.3, 420, lx, 424], radius=2, fill=CYAN)

    # ACT 2: REVEAL (5 - 10.5s)
    elif t < 10.5:
        lt = t - 5.0
        p = ease_out(lt / 0.8)
        draw_logo_mark(draw, W // 2, 225, int(104 * (0.85 + 0.15 * p)), p)
        draw_centered_text(draw, 315, "Remoq", F_HERO, lerp_col(VOID, WHITE, p), (1 - p) * 20)
        p2 = ease_out((lt - 0.7) / 0.7)
        draw_centered_text(draw, 405, "Your PC, at the speed of QUIC.", F_SUB, lerp_col(VOID, CYAN, p2), (1 - p2) * 18)
        p3 = ease_out((lt - 1.4) / 0.7)
        if lt > 1.3:
            pills = ["Pure Rust", "Ultra-Lightweight", "24/7 Unbreakable"]
            pw = 210
            gap = 20
            total = len(pills) * pw + (len(pills) - 1) * gap
            sx = (W - total) // 2
            for i, label in enumerate(pills):
                bx = sx + i * (pw + gap)
                draw.rounded_rectangle([bx, 475, bx + pw, 520], radius=22, fill=ELEVATED, outline=lerp_col(VOID, LINE, p3), width=2)
                bb = draw.textbbox((0, 0), label, font=F_SMALL)
                draw.text((bx + (pw - (bb[2] - bb[0])) // 2, 487), label, font=F_SMALL, fill=lerp_col(VOID, WHITE, p3))

    # ACT 3: DUAL MODES (10.5 - 16.5s)
    elif t < 16.5:
        lt = t - 10.5
        p = ease_out(lt / 0.7)
        draw_centered_text(draw, 95, "Two modes. Zero compromise.", F_TITLE, lerp_col(VOID, WHITE, p), (1 - p) * 18)

        # Left card: Human Mode
        cw, ch = 490, 320
        gap = 40
        sx = (W - (cw * 2 + gap)) // 2
        y0 = 215
        draw.rounded_rectangle([sx, y0, sx + cw, y0 + ch], radius=20, fill=SURFACE, outline=CYAN, width=2)
        draw.text((sx + 34, y0 + 36), "HUMAN MODE", font=F_MONO, fill=CYAN)
        draw.text((sx + 34, y0 + 82), "Friend-to-Friend P2P", font=F_CARD_T, fill=WHITE)
        draw.text((sx + 34, y0 + 135), "Share a 9-digit ID. Direct QUIC.", font=F_CARD_B, fill=MUTED)
        draw.text((sx + 34, y0 + 170), "Crisp text, zero lag, auto-reconnect.", font=F_CARD_B, fill=MUTED)
        draw.rounded_rectangle([sx + 34, y0 + 232, sx + 280, y0 + 282], radius=10, fill=ELEVATED, outline=LINE, width=1)
        draw.text((sx + 56, y0 + 244), "741-902-518", font=F_MONO, fill=WHITE)

        # Right card: Agent Mode
        rx = sx + cw + gap
        draw.rounded_rectangle([rx, y0, rx + cw, y0 + ch], radius=20, fill=SURFACE, outline=EMERALD, width=2)
        draw.text((rx + 34, y0 + 36), "AGENT MODE", font=F_MONO, fill=EMERALD)
        draw.text((rx + 34, y0 + 82), "Remote AI Control", font=F_CARD_T, fill=WHITE)
        draw.text((rx + 34, y0 + 135), "Never install agents on your PC.", font=F_CARD_B, fill=MUTED)
        draw.text((rx + 34, y0 + 170), "ChatGPT Dots · Claude Duet · Grok Bot", font=F_CARD_B, fill=WHITE)
        draw.text((rx + 34, y0 + 204), "Muse · Hermes · Any MCP Agent", font=F_CARD_B, fill=WHITE)
        draw.rounded_rectangle([rx + 34, y0 + 248, rx + 310, y0 + 292], radius=10, fill=ELEVATED, outline=EMERALD, width=1)
        draw.text((rx + 54, y0 + 258), "Zero local agent install", font=F_SMALL, fill=EMERALD)

    # ACT 4: CONTROL & PRIVACY HUD (16.5 - 21.5s)
    elif t < 21.5:
        lt = t - 16.5
        paused = 1.6 < lt < 3.4
        p = ease_out(lt / 0.6)
        draw_centered_text(draw, 100, "Always in your control.", F_TITLE, lerp_col(VOID, WHITE, p))

        # Top HUD pill
        hw, hh = 640, 74
        hx, hy = (W - hw) // 2, 225
        dot_col = AMBER if paused else EMERALD
        status_txt = "PAUSED · Press P to resume" if paused else "LIVE · AI Agent"
        draw.rounded_rectangle([hx, hy, hx + hw, hy + hh], radius=37, fill=ELEVATED, outline=dot_col, width=3)
        draw.ellipse([hx + 28, hy + 25, hx + 52, hy + 49], fill=dot_col)
        draw.text((hx + 70, hy + 24), status_txt, font=F_MONO, fill=WHITE)
        draw.rounded_rectangle([hx + hw - 170, hy + 16, hx + hw - 70, hy + hh - 16], radius=20, fill=SURFACE, outline=AMBER if not paused else EMERALD, width=2)
        draw.text((hx + hw - 148, hy + 26), "Esc" if not paused else "Resume", font=F_SMALL, fill=AMBER if not paused else EMERALD)
        draw.rounded_rectangle([hx + hw - 58, hy + 16, hx + hw - 16, hy + hh - 16], radius=21, fill=SURFACE, outline=ROSE, width=2)
        draw.text((hx + hw - 44, hy + 24), "X", font=F_SMALL, fill=ROSE)

        # Privacy shield cards
        cards = [
            ("Approve / Reject", "One popup before access", EMERALD),
            ("Password Masking", "Secrets blacked out pre-encode", CYAN),
            ("No Silent Leaks", "Clipboard & files locked off", AMBER),
        ]
        cw, gap = 340, 28
        sx = (W - (3 * cw + 2 * gap)) // 2
        for i, (ct, cb, col) in enumerate(cards):
            cx = sx + i * (cw + gap)
            draw.rounded_rectangle([cx, 370, cx + cw, 510], radius=16, fill=SURFACE, outline=LINE, width=2)
            draw.line([(cx + 24, 370), (cx + 120, 370)], fill=col, width=4)
            draw.text((cx + 24, 405), ct, font=F_CARD_T, fill=WHITE)
            draw.text((cx + 24, 452), cb, font=F_CARD_B, fill=MUTED)

    # ACT 5: END CARD (21.5 - 26.0s) — Poster frame is here!
    else:
        lt = t - 21.5
        p = ease_out(lt / 0.8)
        draw_logo_mark(draw, W // 2, 275, 118, p)
        draw_centered_text(draw, 370, "Remoq", F_HERO, lerp_col(VOID, WHITE, p))
        draw_centered_text(draw, 462, "Your PC, at the speed of QUIC.", F_SUB, lerp_col(VOID, CYAN, p))

    return img


def generate_soundtrack():
    sr = 44100
    n = int(sr * DURATION)
    t = np.linspace(0, DURATION, n, endpoint=False)

    # Warm futuristic ambient chord pad (D minor 9 -> Fmaj7 -> Cadd9 -> D)
    freqs = [146.83, 220.00, 261.63, 329.63]
    sig = np.zeros(n, dtype=np.float64)
    for i, f in enumerate(freqs):
        lfo = 0.75 + 0.25 * np.sin(2 * np.pi * (0.12 + i * 0.04) * t)
        sig += np.sin(2 * np.pi * f * t) * lfo * (0.16 / (i + 1))

    # Soft rhythmic pulse at act transitions
    for cue in [0.0, 5.0, 10.5, 16.5, 21.5]:
        env = np.where((t >= cue) & (t < cue + 1.4), np.exp(-(t - cue) * 3.8), 0.0)
        sig += env * np.sin(2 * np.pi * (110.0 + cue * 2) * np.maximum(0.0, t - cue)) * 0.22

    # Master fade in/out
    fade_in = np.minimum(1.0, t / 0.8)
    fade_out = np.minimum(1.0, (DURATION - t) / 1.5)
    sig *= fade_in * fade_out
    sig = np.clip(sig, -0.95, 0.95)
    pcm = (sig * 32767).astype(np.int16)

    with wave.open(TMP_WAV, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(pcm.tobytes())


def main():
    print("Generating soundtrack...")
    generate_soundtrack()

    print(f"Rendering {TOTAL_FRAMES} frames at {W}x{H} @ {FPS}fps...")
    cmd = [
        "ffmpeg", "-y",
        "-f", "rawvideo", "-pix_fmt", "rgb24",
        "-s", f"{W}x{H}", "-r", str(FPS),
        "-i", "-",
        "-i", TMP_WAV,
        "-c:v", "libx264", "-preset", "medium", "-crf", "22", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "128k",
        "-movflags", "+faststart",
        "-shortest",
        OUT_MP4,
    ]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

    poster_idx = int(24.0 * FPS)
    for i in range(TOTAL_FRAMES):
        frame = render_frame(i)
        if i == poster_idx:
            frame.save(OUT_POSTER, "PNG")
        proc.stdin.write(frame.tobytes())

    proc.stdin.close()
    rc = proc.wait()
    if rc != 0:
        raise RuntimeError(f"ffmpeg failed with exit code {rc}")

    # Create animated WebP highlight for README (compact loop from reveal + dual modes + HUD)
    print("Generating animated README highlight WebP...")
    subprocess.run([
        "ffmpeg", "-y",
        "-ss", "5.2", "-t", "14",
        "-i", OUT_MP4,
        "-vf", "fps=10,scale=800:-1:flags=lanczos",
        "-loop", "0",
        "-q:v", "70",
        OUT_WEBP,
    ], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

    if os.path.exists(TMP_WAV):
        os.remove(TMP_WAV)

    print("DONE!")
    for p in (OUT_MP4, OUT_POSTER, OUT_WEBP):
        print(f"  {p} ({os.path.getsize(p) // 1024} KB)")


if __name__ == "__main__":
    main()
