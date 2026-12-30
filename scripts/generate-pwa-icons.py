#!/usr/bin/env python3
"""Regenerates the PWA icon set from the HOSTELOS door mark.

Requires `rsvg-convert` (librsvg). The generated PNGs are committed under
`public/icons/`, so this script only needs to run when the brand mark or
sizing changes:

    python3 scripts/generate-pwa-icons.py
"""

from __future__ import annotations

import subprocess
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "public" / "icons"

# Lucide "door-open" glyph (24x24 viewBox).
DOOR_PATHS = """
  <path d="M10 21H2"/>
  <path d="M10 3H7a2 2 0 0 0-2 2v16"/>
  <path d="M14 12h.01"/>
  <path d="M19 21V5a2 2 0 0 0-1.675-1.974l-6.163-1.013A1 1 0 0 0 10 3v18a1 1 0 0 0 1.124.992z"/>
  <path d="M22 21h-3"/>
"""

DEFS = """
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="512" y2="512" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#0d5bc9"/>
      <stop offset="0.58" stop-color="#0a47a9"/>
      <stop offset="1" stop-color="#0b3f94"/>
    </linearGradient>
    <radialGradient id="glow" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse"
      gradientTransform="translate(150 118) rotate(45) scale(340)">
      <stop offset="0" stop-color="#ffffff" stop-opacity="0.32"/>
      <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="warm" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse"
      gradientTransform="translate(486 512) rotate(-45) scale(320)">
      <stop offset="0" stop-color="#f06135" stop-opacity="0.82"/>
      <stop offset="1" stop-color="#f06135" stop-opacity="0"/>
    </radialGradient>
  </defs>
"""


def build_svg(size: int, *, rounded: bool, glyph_ratio: float) -> str:
    radius = size * 0.22 if rounded else 0
    glyph = size * glyph_ratio
    offset = (size - glyph) / 2
    scale = glyph / 24
    # Keep the glyph stroke visually proportional to the canvas (~4.1% of size).
    stroke = (size * 0.041) / scale
    return f"""<svg xmlns="http://www.w3.org/2000/svg" width="{size}" height="{size}" viewBox="0 0 {size} {size}">
{DEFS}
  <rect x="0" y="0" width="{size}" height="{size}" rx="{radius:.2f}" fill="url(#bg)"/>
  <rect x="0" y="0" width="{size}" height="{size}" rx="{radius:.2f}" fill="url(#glow)"/>
  <rect x="0" y="0" width="{size}" height="{size}" rx="{radius:.2f}" fill="url(#warm)"/>
  <g transform="translate({offset:.2f} {offset:.2f}) scale({scale:.4f})" fill="none" stroke="#ffffff"
     stroke-width="{stroke:.3f}" stroke-linecap="round" stroke-linejoin="round">
{DOOR_PATHS}
  </g>
</svg>
"""


def render(name: str, size: int, *, rounded: bool, glyph_ratio: float) -> None:
    svg = build_svg(size, rounded=rounded, glyph_ratio=glyph_ratio)
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile("w", suffix=".svg", delete=False) as handle:
        handle.write(svg)
        tmp_path = Path(handle.name)
    try:
        subprocess.run(
            [
                "rsvg-convert",
                "--width",
                str(size),
                "--height",
                str(size),
                str(tmp_path),
                "-o",
                str(OUT_DIR / name),
            ],
            check=True,
        )
    finally:
        tmp_path.unlink(missing_ok=True)
    print(f"wrote {OUT_DIR / name} ({size}x{size})")


def main() -> None:
    render("icon-192.png", 192, rounded=True, glyph_ratio=0.56)
    render("icon-512.png", 512, rounded=True, glyph_ratio=0.56)
    # Maskable: full-bleed square, glyph kept well inside the 80% safe circle.
    render("icon-maskable-512.png", 512, rounded=False, glyph_ratio=0.44)
    # iOS applies its own rounded mask to apple-touch-icons.
    render("apple-touch-icon.png", 180, rounded=False, glyph_ratio=0.54)


if __name__ == "__main__":
    main()
