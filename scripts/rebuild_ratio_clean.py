#!/usr/bin/env python3
"""Remove the baked round text while preserving the original title background."""

from pathlib import Path

import cv2
import numpy as np


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "assets" / "vote-ratio-template.jpg"
OUTPUT = ROOT / "assets" / "vote-ratio-clean-v3.jpg"


def remove_title(image: np.ndarray) -> np.ndarray:
    source = image.astype(np.float32)
    result = source.copy()
    height = image.shape[0]

    # The whole yellow sentence is replaced in the web UI. Build a broad,
    # low-contrast blue field for the title band and feather it over 24px so
    # neither the old glyphs nor a rectangular patch can show through.
    x0, x1, y0, y1 = 35, 725, 55, 155
    width = x1 - x0
    # OpenCV stores channels as BGR; these values render as the template blue.
    top_color = np.array([161.0, 83.0, 1.0], dtype=np.float32)
    bottom_color = np.array([168.0, 87.0, 0.0], dtype=np.float32)
    for y in range(y0, y1):
        t = (y - y0) / max(1, y1 - y0 - 1)
        smooth = t * t * (3.0 - 2.0 * t)
        color = top_color * (1.0 - smooth) + bottom_color * smooth
        horizontal = np.linspace(0.0, 1.0, width, dtype=np.float32)[:, None]
        field = color[None, :] + (horizontal - 0.5) * np.array([5.0, 3.0, 1.0], dtype=np.float32)
        vertical_fade = min(1.0, (y - y0 + 1) / 24.0, (y1 - y + 1) / 24.0)
        result[y, x0:x1] = source[y, x0:x1] * (1.0 - vertical_fade) + field * vertical_fade

    for x in range(x0, x1):
        horizontal_fade = min(1.0, (x - x0 + 1) / 25.0, (x1 - x + 1) / 25.0)
        result[y0:y1, x] = source[y0:y1, x] * (1.0 - horizontal_fade) + result[y0:y1, x] * horizontal_fade

    # Clear the baked white "投票比例" label as well. It is redrawn in the
    # same font family as the editable yellow sentence in the web layer.
    lx0, lx1 = 705, 950
    for y in range(y0, y1):
        left_anchor = np.median(result[y, 690:705], axis=0)
        right_anchor = np.median(source[y, 950:970], axis=0)
        t = np.linspace(0.0, 1.0, lx1 - lx0, dtype=np.float32)[:, None]
        field = left_anchor[None, :] * (1.0 - t) + right_anchor[None, :] * t
        vertical_fade = min(1.0, (y - y0 + 1) / 24.0, (y1 - y + 1) / 24.0)
        result[y, lx0:lx1] = source[y, lx0:lx1] * (1.0 - vertical_fade) + field * vertical_fade

    # The source portraits bleed a few pixels below the fifth row. Those
    # pixels sit outside the HTML row overlays and appear as dark slivers.
    # Replace only the bleed strips with the adjacent clean blue background.
    for top in (170, 316, 463, 609, 757):
        start, end = top + 127, min(height, top + 138)
        if start >= end:
            continue
        clean_fill = np.median(result[min(height - 1, top + 133):min(height, top + 140), 198:225], axis=(0, 1))
        for y in range(start, end):
            result[y, 55:196] = clean_fill

    return np.clip(result, 0, 255).astype(np.uint8)


def main() -> None:
    image = cv2.imread(str(SOURCE), cv2.IMREAD_COLOR)
    if image is None:
        raise SystemExit(f"Unable to read {SOURCE}")
    clean = remove_title(image)
    cv2.imwrite(str(OUTPUT), clean, [cv2.IMWRITE_JPEG_QUALITY, 100])


if __name__ == "__main__":
    main()
