#!/usr/bin/env python3
"""Regenerates the HOSTELOS PWA icon set and favicon from the hostel mark.

Requires `rsvg-convert` (librsvg) and Pillow. The generated PNGs are committed
under `public/icons/` and `src/app/favicon.ico`, so this script only needs to
run when the brand mark or sizing changes:

    python3 scripts/generate-pwa-icons.py
"""

from __future__ import annotations

import subprocess
import tempfile
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "public" / "icons"
FAVICON = ROOT / "src" / "app" / "favicon.ico"

# Hostel building mark (40x40 viewBox) — keep in sync with HostelMark in
# src/components/shared/logo.tsx.
BUILDING_MARK = """
  <g fill="none">
    <path d="M13 10.4A7 7 0 0 1 27 10.4" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M6.4 10.6H33.6L30.6 14.8H9.4Z" fill="#ffffff" stroke="#ffffff" stroke-width="1.2" stroke-linejoin="round"/>
    <path fill-rule="evenodd" fill="#ffffff" d="M10.2 14.2H29.8V19.6H10.2Z M12.25 15.5H14.85V18.2H12.25Z M16.55 15.5H19.15V18.2H16.55Z M20.85 15.5H23.45V18.2H20.85Z M25.15 15.5H27.75V18.2H25.15Z"/>
    <path d="M8 20.4H32V22H8Z" fill="#ffffff"/>
    <path fill-rule="evenodd" fill="#ffffff" d="M10.2 22H29.8V30.8H10.2Z M16.6 23.9H19.1V30H16.6Z M20.9 23.9H23.4V30H20.9Z M12 23.6H15V27.1H12Z M25 23.6H28V27.1H25Z"/>
    <path d="M8.6 30.8H31.4V32H8.6Z" fill="#ffffff"/>
    <path d="M16.6 33H23.4V34.2H16.6Z M14.4 34.9H25.6V36.1H14.4Z M12.2 36.8H27.8V38H12.2Z" fill="#ffffff"/>
  </g>
"""


def build_svg(size: int, *, rounded: bool, glyph_ratio: float) -> str:
    radius = size * 0.22 if rounded else 0
    glyph = size * glyph_ratio
    offset = (size - glyph) / 2
    scale = glyph / 40
    return f"""<svg xmlns="http://www.w3.org/2000/svg" width="{size}" height="{size}" viewBox="0 0 {size} {size}">
  <rect x="0" y="0" width="{size}" height="{size}" rx="{radius:.2f}" fill="#0a47a9"/>
  <g transform="translate({offset:.2f} {offset:.2f}) scale({scale:.4f})">
{BUILDING_MARK}
  </g>
</svg>
"""


def render_png(svg: str, size: int, target: Path) -> None:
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
                str(target),
            ],
            check=True,
        )
    finally:
        tmp_path.unlink(missing_ok=True)


def render(name: str, size: int, *, rounded: bool, glyph_ratio: float) -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    target = OUT_DIR / name
    render_png(build_svg(size, rounded=rounded, glyph_ratio=glyph_ratio), size, target)
    print(f"wrote {target} ({size}x{size})")


def render_favicon() -> None:
    with tempfile.TemporaryDirectory() as tmp:
        png_path = Path(tmp) / "favicon-48.png"
        render_png(build_svg(48, rounded=True, glyph_ratio=0.82), 48, png_path)
        with Image.open(png_path) as image:
            image.save(FAVICON, format="ICO", sizes=[(16, 16), (32, 32), (48, 48)])
    print(f"wrote {FAVICON} (16/32/48)")


def main() -> None:
    render("icon-192.png", 192, rounded=True, glyph_ratio=0.72)
    render("icon-512.png", 512, rounded=True, glyph_ratio=0.72)
    # Maskable: full-bleed square, glyph kept inside the 80% safe circle.
    render("icon-maskable-512.png", 512, rounded=False, glyph_ratio=0.64)
    # iOS applies its own rounded mask to apple-touch-icons.
    render("apple-touch-icon.png", 180, rounded=False, glyph_ratio=0.68)
    render_favicon()


if __name__ == "__main__":
    main()
