#!/usr/bin/env python3
"""Rebuild the editable thumbnail background without rectangular patches."""

from pathlib import Path

import cv2
import numpy as np


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "assets" / "thumbnail-original.jpg"
SLIDE_SOURCE = ROOT / "assets" / "template-original.jpg"
VOTE_THUMB_SOURCE = ROOT / "assets" / "vote-thumbnail-template.jpg"
OUTPUT_DIR = ROOT / "tmp" / "thumbnail-clean-variants"
FINAL_OUTPUT = ROOT / "assets" / "thumbnail-clean.png"


def text_mask(image: np.ndarray) -> np.ndarray:
    blue, green, red = cv2.split(image)
    round_mask = np.zeros(image.shape[:2], dtype=np.uint8)
    name_mask = np.zeros(image.shape[:2], dtype=np.uint8)

    # Remove only the editable round suffix from the white headline.
    white = (
        (red > 165)
        & (green > 165)
        & (blue > 165)
        & ((np.maximum.reduce([red, green, blue]).astype(np.int16) - np.minimum.reduce([red, green, blue])) < 45)
    )
    round_region = np.zeros(image.shape[:2], dtype=bool)
    round_region[93:135, 211:360] = True
    round_mask[white & round_region] = 255

    # Remove the original yellow player name while preserving the yellow MVP.
    yellow = (
        (red > 145)
        & (green > 145)
        & (blue < 210)
        & ((red.astype(np.int16) + green.astype(np.int16) - 2 * blue.astype(np.int16)) > 75)
    )
    name_region = np.zeros(image.shape[:2], dtype=bool)
    name_region[176:252, 35:325] = True
    name_mask[yellow & name_region] = 255

    # Include antialiasing and the dark drop shadow around both text layers.
    round_kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9))
    name_kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (17, 17))
    round_mask = cv2.dilate(round_mask, round_kernel, iterations=1)
    name_mask = cv2.dilate(name_mask, name_kernel, iterations=1)
    return cv2.bitwise_or(round_mask, name_mask)


def coons_fill(image: np.ndarray, left: int, top: int, right: int, bottom: int) -> np.ndarray:
    """Fill a rectangle with a surface that exactly matches all four edges."""
    result = image.astype(np.float32).copy()
    width = right - left + 1
    height = bottom - top + 1
    x_weight = np.linspace(0, 1, width, dtype=np.float32)[:, None]
    y_weight = np.linspace(0, 1, height, dtype=np.float32)[:, None]

    edge_top = result[top, left : right + 1]
    edge_bottom = result[bottom, left : right + 1]
    edge_left = result[top : bottom + 1, left]
    edge_right = result[top : bottom + 1, right]
    corner_tl = result[top, left]
    corner_tr = result[top, right]
    corner_bl = result[bottom, left]
    corner_br = result[bottom, right]

    vertical = (1 - y_weight[:, None]) * edge_top[None, :, :] + y_weight[:, None] * edge_bottom[None, :, :]
    horizontal = (1 - x_weight[None, :, :]) * edge_left[:, None, :] + x_weight[None, :, :] * edge_right[:, None, :]
    corners = (
        (1 - y_weight[:, None]) * ((1 - x_weight[None, :, :]) * corner_tl + x_weight[None, :, :] * corner_tr)
        + y_weight[:, None] * ((1 - x_weight[None, :, :]) * corner_bl + x_weight[None, :, :] * corner_br)
    )
    patch = vertical + horizontal - corners
    result[top : bottom + 1, left : right + 1] = np.clip(patch, 0, 255)
    return result.astype(np.uint8)


def rebuild_editable_background(image: np.ndarray) -> np.ndarray:
    """Remove editable text using two continuous, seam-free blue fields.

    The source thumbnail is a flattened JPEG, so copying donor rectangles
    leaves hard edges. The editable areas are therefore rebuilt from smooth
    colour fields, with only the fixed MVP glyph restored from the source.
    """
    source = image.astype(np.float32)
    height, width = image.shape[:2]
    result = source.copy()

    # Replace the baked round suffix (x213 onward) with a vertical field
    # interpolated from clean rows immediately above and below the title.
    rx0, rx1, ry0, ry1 = 211, 333, 94, 138
    top = np.median(source[ry0:ry0 + 4, rx0:rx1], axis=0)
    bottom = np.median(source[ry1 - 4:ry1, rx0:rx1], axis=0)
    for y in range(ry0, ry1):
        t = (y - ry0) / max(1, ry1 - ry0 - 1)
        smooth = t * t * (3.0 - 2.0 * t)
        result[y, rx0:rx1] = top * (1.0 - smooth) + bottom * smooth

    # One custom blue gradient covers the complete lower half. It starts
    # below MVP and fades over the existing background so there is no seam.
    yy = np.arange(height, dtype=np.float32)[:, None]
    xx = np.arange(width, dtype=np.float32)[None, :]
    vertical = np.clip((yy - 158.0) / 105.0, 0.0, 1.0)
    vertical = vertical * vertical * (3.0 - 2.0 * vertical)
    horizontal = (xx / max(1.0, width - 1.0))
    # BGR: deep blue at the top, a slightly brighter blue at the bottom.
    top_color = np.array([174.0, 91.0, 1.0], dtype=np.float32)
    bottom_color = np.array([214.0, 133.0, 4.0], dtype=np.float32)
    field = top_color[None, None, :] * (1.0 - vertical[:, :, None]) + bottom_color[None, None, :] * vertical[:, :, None]
    field = field + (horizontal[:, :, None] - 0.5) * np.array([10.0, 8.0, 0.0], dtype=np.float32)
    field = np.broadcast_to(field, source.shape)

    # Fade the whole canvas into the custom field. A soft mask clears only the
    # old player glyph and shadow, so the transition remains continuous.
    b, g, r = cv2.split(image)
    yellow = (
        (r > 145) & (g > 145) & (b < 210)
        & ((r.astype(np.int16) + g.astype(np.int16) - 2 * b.astype(np.int16)) > 60)
    )
    name_mask = np.zeros((height, width), dtype=np.uint8)
    name_mask[176:255, 45:335] = yellow[176:255, 45:335].astype(np.uint8) * 255
    name_mask = cv2.dilate(name_mask, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (13, 13)), iterations=1)
    name_alpha = cv2.GaussianBlur(name_mask, (0, 0), 2.5).astype(np.float32) / 255.0
    # The old name also leaves a dark JPEG shadow that is not yellow enough
    # for the colour mask. Clear the central name panel with feathered edges;
    # the feather keeps the left fixed artwork continuous.
    panel_x = np.clip((xx - 58.0) / 32.0, 0.0, 1.0)
    panel_x = panel_x * panel_x * (3.0 - 2.0 * panel_x)
    panel_y = np.clip((yy - 169.0) / 16.0, 0.0, 1.0)
    panel_y = panel_y * panel_y * (3.0 - 2.0 * panel_y)
    panel_bottom = 1.0 - np.clip((yy - 258.0) / 12.0, 0.0, 1.0)
    panel_bottom = panel_bottom * panel_bottom * (3.0 - 2.0 * panel_bottom)
    panel_alpha = panel_x * panel_y * panel_bottom
    panel_alpha = np.broadcast_to(panel_alpha, (height, width))
    alpha = np.clip((yy - 158.0) / 34.0, 0.0, 1.0)
    alpha = alpha * alpha * (3.0 - 2.0 * alpha)
    alpha = np.broadcast_to(alpha, (height, width)).copy()
    # Keep the fixed blue player/trophy artwork on the left. Blend it into
    # the new field gradually toward the centre instead of cutting a column.
    left_keep = np.clip((140.0 - xx) / 105.0, 0.0, 1.0)
    left_keep = left_keep * left_keep * (3.0 - 2.0 * left_keep)
    alpha *= 1.0 - left_keep
    alpha = np.maximum(alpha, name_alpha)
    alpha = np.maximum(alpha, panel_alpha)
    result = source * (1.0 - alpha[:, :, None]) + field * alpha[:, :, None]

    # Smooth the artwork-to-field handoff horizontally. This removes the last
    # faint vertical trace without touching the fixed elements above MVP.
    transition = cv2.GaussianBlur(result, (31, 1), 10.0, 0.0)
    blend_x = np.clip((xx - 40.0) / 35.0, 0.0, 1.0)
    blend_x = blend_x * blend_x * (3.0 - 2.0 * blend_x)
    blend_x *= 1.0 - np.clip((xx - 145.0) / 35.0, 0.0, 1.0)
    blend_y = np.clip((yy - 174.0) / 12.0, 0.0, 1.0)
    blend = np.broadcast_to(blend_x * blend_y, (height, width))
    result = result * (1.0 - blend[:, :, None]) + transition * blend[:, :, None]

    # Apply the round field after the lower-panel blend so the baked suffix
    # cannot leak back in when the full-canvas gradient is composited.
    for y in range(ry0, ry1):
        t = (y - ry0) / max(1, ry1 - ry0 - 1)
        smooth = t * t * (3.0 - 2.0 * t)
        result[y, rx0:rx1] = top * (1.0 - smooth) + bottom * smooth

    # Keep the immutable MVP lettering crisp while the surrounding background
    # transitions into the new field.
    mvp = (
        (r > 145) & (g > 145) & (b < 210)
        & ((r.astype(np.int16) + g.astype(np.int16) - 2 * b.astype(np.int16)) > 75)
    )
    mvp_region = np.zeros_like(mvp)
    mvp_region[140:177, 115:235] = mvp[140:177, 115:235]
    mvp_mask = cv2.dilate(mvp_region.astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3)), iterations=1).astype(bool)
    result[mvp_mask] = source[mvp_mask]
    return np.clip(result, 0, 255).astype(np.uint8)


def main() -> None:
    image = cv2.imread(str(SOURCE), cv2.IMREAD_COLOR)
    if image is None:
        raise SystemExit(f"Unable to read {SOURCE}")

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    mask = text_mask(image)
    cv2.imwrite(str(OUTPUT_DIR / "mask.png"), mask)
    cv2.imwrite(str(OUTPUT_DIR / "telea-r3.jpg"), cv2.inpaint(image, mask, 3, cv2.INPAINT_TELEA), [cv2.IMWRITE_JPEG_QUALITY, 96])
    cv2.imwrite(str(OUTPUT_DIR / "telea-r5.jpg"), cv2.inpaint(image, mask, 5, cv2.INPAINT_TELEA), [cv2.IMWRITE_JPEG_QUALITY, 96])
    cv2.imwrite(str(OUTPUT_DIR / "navier-r3.jpg"), cv2.inpaint(image, mask, 3, cv2.INPAINT_NS), [cv2.IMWRITE_JPEG_QUALITY, 96])
    coons = coons_fill(image, 34, 174, 326, 254)
    round_mask = np.zeros_like(mask)
    round_mask[89:139, 216:360] = mask[89:139, 216:360]
    coons = cv2.inpaint(coons, round_mask, 4, cv2.INPAINT_TELEA)
    cv2.imwrite(str(OUTPUT_DIR / "coons.jpg"), coons, [cv2.IMWRITE_JPEG_QUALITY, 96])
    clean = rebuild_editable_background(image)
    cv2.imwrite(str(OUTPUT_DIR / "donor-fill.jpg"), clean, [cv2.IMWRITE_JPEG_QUALITY, 96])
    cv2.imwrite(str(FINAL_OUTPUT), clean, [cv2.IMWRITE_PNG_COMPRESSION, 3])
    cv2.imwrite(str(ROOT / "assets" / "thumbnail-clean.jpg"), clean, [cv2.IMWRITE_JPEG_QUALITY, 100])


if __name__ == "__main__":
    main()
