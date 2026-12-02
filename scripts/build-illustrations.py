#!/usr/bin/env python3
r"""
LẠNG Illustration System V1 — Offline Asset Processing Pipeline (Phase 2D.1+)

Cách chạy (từ thư mục gốc repo, Windows PowerShell):
    tools\.venv\Scripts\python.exe scripts\build-illustrations.py

Môi trường & giới hạn kỹ thuật:
- Chỉ sử dụng Python 3 standard library (KHÔNG cần Pillow/pip install, KHÔNG thêm dependency vào runtime mobile).
- Dùng Windows PowerShell + .NET System.Drawing (Format32bppPArgb Premultiplied-Alpha HighQualityBicubic) để thu phóng không viền xám và tách nền Border-Seeded Flood-Fill cho ảnh có nền trắng đục.
- Dùng Microsoft Edge headless (msedge.exe) để rasterize SVG nội bộ (Wordmark LẠNG 2 biến thể, Brand Leaf, 21 UI Icons) ở độ phân giải 3× supersampling trước khi thu về kích thước đích.
- Giới hạn nền tảng: Script hiện tối ưu cho môi trường phát triển Windows (chủ repo dùng Windows). Nếu chạy trên macOS/Linux cần thay bước rasterize bằng resvg/rsvg-convert và resize bằng Pillow/Sharp.
- Chính sách chất lượng (D08): 100% PNG 32-bit Lossless (Paeth adaptive filter + zlib level 9), KHÔNG quantization, KHÔNG kéo giãn hình, bảo toàn nguyên vẹn SHA-256 toàn bộ ảnh gốc.
"""

from __future__ import annotations

import argparse
import base64
import hashlib
import json
import os
import shutil
import struct
import subprocess
import tempfile
import zlib
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
SAMPLES_DIR = REPO_ROOT / "docs" / "design" / "v2" / "samples"
RAW_P1_DIR = REPO_ROOT / "docs" / "design" / "v2" / "raw_p1"
OUT_ROOT = REPO_ROOT / "apps" / "mobile" / "assets" / "illustrations"
PREVIEWS_DIR = REPO_ROOT / "docs" / "design" / "v2" / "previews"

# ---------------------------------------------------------------------------
# Pure-Python 32-bit Lossless PNG Optimizer (Paeth + zlib level 9, 0% loss)
# ---------------------------------------------------------------------------

def _paeth(a: int, b: int, c: int) -> int:
    p = a + b - c
    pa = abs(p - a)
    pb = abs(p - b)
    pc = abs(p - c)
    if pa <= pb and pa <= pc:
        return a
    if pb <= pc:
        return b
    return c


def _png_chunk(tag: bytes, data: bytes) -> bytes:
    crc = zlib.crc32(tag + data) & 0xFFFFFFFF
    return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", crc)


def _decode_png_rgba(path: Path) -> tuple[int, int, bytearray]:
    """Read an 8-bit RGB or RGBA PNG into raw RGBA bytes."""
    raw = path.read_bytes()
    assert raw[:8] == b"\x89PNG\r\n\x1a\n", f"Not a PNG: {path}"
    pos = 8
    w = h = bd = ct = 0
    idat = bytearray()
    while pos < len(raw):
        length = struct.unpack(">I", raw[pos:pos + 4])[0]
        tag = raw[pos + 4:pos + 8]
        chunk = raw[pos + 8:pos + 8 + length]
        pos += 12 + length
        if tag == b"IHDR":
            w, h, bd, ct = struct.unpack(">IIBB", chunk[:10])
        elif tag == b"IDAT":
            idat.extend(chunk)
        elif tag == b"IEND":
            break
    assert bd == 8 and ct in (2, 6), f"Unsupported PNG format bd={bd} ct={ct}: {path}"
    bpp = 4 if ct == 6 else 3
    stride = w * bpp
    decomp = zlib.decompress(bytes(idat))
    out = bytearray(w * h * 4)
    prev = bytearray(stride)
    idx = 0
    for y in range(h):
        ftype = decomp[idx]
        idx += 1
        row = bytearray(decomp[idx:idx + stride])
        idx += stride
        if ftype == 1:
            for i in range(bpp, stride):
                row[i] = (row[i] + row[i - bpp]) & 0xFF
        elif ftype == 2:
            for i in range(stride):
                row[i] = (row[i] + prev[i]) & 0xFF
        elif ftype == 3:
            for i in range(stride):
                a = row[i - bpp] if i >= bpp else 0
                row[i] = (row[i] + ((a + prev[i]) >> 1)) & 0xFF
        elif ftype == 4:
            for i in range(stride):
                a = row[i - bpp] if i >= bpp else 0
                b = prev[i]
                c = prev[i - bpp] if i >= bpp else 0
                row[i] = (row[i] + _paeth(a, b, c)) & 0xFF
        prev = row
        dst_off = y * w * 4
        if bpp == 4:
            out[dst_off:dst_off + w * 4] = row
        else:
            for x in range(w):
                s = x * 3
                d = dst_off + x * 4
                out[d] = row[s]
                out[d + 1] = row[s + 1]
                out[d + 2] = row[s + 2]
                out[d + 3] = 255
    return w, h, out


def optimize_png_lossless(path: Path, opaque_rgb: bool = False) -> int:
    """Re-encode PNG with 0% loss using adaptive row filtering + zlib level 9."""
    w, h, rgba = _decode_png_rgba(path)
    # Zero RGB on fully transparent pixels for dramatically better lossless compression
    if not opaque_rgb:
        for i in range(0, len(rgba), 4):
            if rgba[i + 3] == 0:
                rgba[i] = 0
                rgba[i + 1] = 0
                rgba[i + 2] = 0
        bpp = 4
        ct = 6
        raw_rows = [rgba[y * w * 4:(y + 1) * w * 4] for y in range(h)]
    else:
        bpp = 3
        ct = 2
        raw_rows = []
        for y in range(h):
            r = bytearray(w * 3)
            base = y * w * 4
            for x in range(w):
                r[x * 3] = rgba[base + x * 4]
                r[x * 3 + 1] = rgba[base + x * 4 + 1]
                r[x * 3 + 2] = rgba[base + x * 4 + 2]
            raw_rows.append(r)

    stride = w * bpp
    filtered = bytearray()
    prev = bytearray(stride)
    for row in raw_rows:
        # Try None (0), Sub (1), Up (2), Paeth (4) and pick smallest sum of abs
        best_f = 4
        best_buf = None
        best_score = 1 << 60
        for ftype in (0, 1, 2, 4):
            buf = bytearray(stride)
            score = 0
            if ftype == 0:
                buf[:] = row
                for v in buf:
                    score += v if v < 128 else 256 - v
            elif ftype == 1:
                for i in range(stride):
                    a = row[i - bpp] if i >= bpp else 0
                    v = (row[i] - a) & 0xFF
                    buf[i] = v
                    score += v if v < 128 else 256 - v
            elif ftype == 2:
                for i in range(stride):
                    v = (row[i] - prev[i]) & 0xFF
                    buf[i] = v
                    score += v if v < 128 else 256 - v
            else:
                for i in range(stride):
                    a = row[i - bpp] if i >= bpp else 0
                    b = prev[i]
                    c = prev[i - bpp] if i >= bpp else 0
                    v = (row[i] - _paeth(a, b, c)) & 0xFF
                    buf[i] = v
                    score += v if v < 128 else 256 - v
            if score < best_score:
                best_score = score
                best_f = ftype
                best_buf = buf
        filtered.append(best_f)
        filtered.extend(best_buf)
        prev = row

    ihdr = struct.pack(">IIBBBBB", w, h, 8, ct, 0, 0, 0)
    comp = zlib.compress(bytes(filtered), level=9)
    out = bytearray(b"\x89PNG\r\n\x1a\n")
    out.extend(_png_chunk(b"IHDR", ihdr))
    out.extend(_png_chunk(b"IDAT", comp))
    out.extend(_png_chunk(b"IEND", b""))
    path.write_bytes(bytes(out))
    return len(out)


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


# ---------------------------------------------------------------------------
# PowerShell + .NET System.Drawing image processor (Premultiplied Alpha +
# Border-Seeded Flood-Fill with Anti-Alias Color Decontamination)
# ---------------------------------------------------------------------------

CSHARP_HELPER = r"""
using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;

public static class LangImageOps {
    public static string ProcessImage(string srcPath, string dstPath, string mode, int targetW, int targetH) {
        using (var srcOrig = new Bitmap(srcPath)) {
            Bitmap src = new Bitmap(srcOrig.Width, srcOrig.Height, PixelFormat.Format32bppArgb);
            using (var g = Graphics.FromImage(src)) {
                g.DrawImage(srcOrig, 0, 0, srcOrig.Width, srcOrig.Height);
            }

            string extra = "";
            if (mode == "floodfill_square") {
                extra = RemoveWhiteBackgroundBorderSeeded(src);
            }

            // Compute alpha bounding box
            int w = src.Width, h = src.Height;
            var rect = new Rectangle(0, 0, w, h);
            var bd = src.LockBits(rect, ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
            byte[] buf = new byte[Math.Abs(bd.Stride) * h];
            Marshal.Copy(bd.Scan0, buf, 0, buf.Length);
            int stride = bd.Stride;
            src.UnlockBits(bd);

            int minX = w, minY = h, maxX = -1, maxY = -1;
            int alphaThreshold = (mode == "voice_footer") ? 4 : 12;
            for (int y = 0; y < h; y++) {
                int row = y * stride;
                for (int x = 0; x < w; x++) {
                    byte a = buf[row + x * 4 + 3];
                    if (a >= alphaThreshold) {
                        if (x < minX) minX = x;
                        if (x > maxX) maxX = x;
                        if (y < minY) minY = y;
                        if (y > maxY) maxY = y;
                    }
                }
            }
            if (maxX < minX) { minX = 0; minY = 0; maxX = w - 1; maxY = h - 1; }

            // Convert to Premultiplied ARGB before HighQualityBicubic resize to avoid dark/grey fringes
            Bitmap premul = new Bitmap(w, h, PixelFormat.Format32bppPArgb);
            using (var g = Graphics.FromImage(premul)) {
                g.CompositingMode = CompositingMode.SourceCopy;
                g.DrawImage(src, 0, 0, w, h);
            }

            Bitmap dst = new Bitmap(targetW, targetH, PixelFormat.Format32bppPArgb);
            using (var g = Graphics.FromImage(dst)) {
                g.Clear(Color.Transparent);
                g.CompositingMode = CompositingMode.SourceOver;
                g.CompositingQuality = CompositingQuality.HighQuality;
                g.InterpolationMode = InterpolationMode.HighQualityBicubic;
                g.SmoothingMode = SmoothingMode.HighQuality;
                g.PixelOffsetMode = PixelOffsetMode.HighQuality;

                using (var ia = new ImageAttributes()) {
                    ia.SetWrapMode(WrapMode.TileFlipXY);

                    if (mode == "square_centered" || mode == "floodfill_square") {
                        int bw = maxX - minX + 1;
                        int bh = maxY - minY + 1;
                        float pad = targetW * 0.08f;
                        float avail = targetW - 2f * pad;
                        float scale = Math.Min(avail / bw, avail / bh);
                        float dw = bw * scale;
                        float dh = bh * scale;
                        float dx = (targetW - dw) / 2f;
                        float dy = (targetH - dh) / 2f;
                        g.DrawImage(premul,
                            new PointF[] { new PointF(dx, dy), new PointF(dx + dw, dy), new PointF(dx, dy + dh) },
                            new RectangleF(minX, minY, bw, bh),
                            GraphicsUnit.Pixel, ia);
                    } else if (mode == "full_frame") {
                        g.DrawImage(premul,
                            new PointF[] { new PointF(0, 0), new PointF(targetW, 0), new PointF(0, targetH) },
                            new RectangleF(0, 0, w, h),
                            GraphicsUnit.Pixel, ia);
                    } else if (mode == "hero_landscape") {
                        // Uniform height fit flush-right, 0% stretch, 0px cropped
                        float scale = (float)targetH / h;
                        float dw = w * scale;
                        float dx = targetW - dw;
                        g.DrawImage(premul,
                            new PointF[] { new PointF(dx, 0), new PointF(dx + dw, 0), new PointF(dx, targetH) },
                            new RectangleF(0, 0, w, h),
                            GraphicsUnit.Pixel, ia);
                    } else if (mode == "voice_footer") {
                        // D09: crop transparent top above painted content (minY..h-1), uniform fit into 800x280, anchored bottom-center, 0% stretch, 0px cropped
                        int cropY = Math.Max(0, minY - 4);
                        int cropH = h - cropY;
                        float scale = Math.Min((float)targetW / w, (float)targetH / cropH);
                        float dw = w * scale;
                        float dh = cropH * scale;
                        float dx = (targetW - dw) / 2f;
                        float dy = targetH - dh;
                        g.DrawImage(premul,
                            new PointF[] { new PointF(dx, dy), new PointF(dx + dw, dy), new PointF(dx, dy + dh) },
                            new RectangleF(0, cropY, w, cropH),
                            GraphicsUnit.Pixel, ia);
                        extra = String.Format("cropY={0};cropH={1};dw={2:F1};dh={3:F1}", cropY, cropH, dw, dh);
                    }
                }
            }

            // Convert back to non-premultiplied 32bpp ARGB for standard PNG saving
            Bitmap finalBmp = new Bitmap(targetW, targetH, PixelFormat.Format32bppArgb);
            using (var g = Graphics.FromImage(finalBmp)) {
                g.CompositingMode = CompositingMode.SourceCopy;
                g.DrawImage(dst, 0, 0, targetW, targetH);
            }
            finalBmp.Save(dstPath, ImageFormat.Png);

            // Compute output stats (white semi-transparent fringe + interior holes check)
            string outStats = MeasureOutputStats(finalBmp);

            finalBmp.Dispose();
            dst.Dispose();
            premul.Dispose();
            src.Dispose();
            return String.Format("bbox=({0},{1})-({2},{3});{4};{5}", minX, minY, maxX, maxY, extra, outStats);
        }
    }

    private static string RemoveWhiteBackgroundBorderSeeded(Bitmap bmp) {
        int w = bmp.Width, h = bmp.Height;
        var rect = new Rectangle(0, 0, w, h);
        var bd = bmp.LockBits(rect, ImageLockMode.ReadWrite, PixelFormat.Format32bppArgb);
        int stride = bd.Stride;
        byte[] buf = new byte[Math.Abs(stride) * h];
        Marshal.Copy(bd.Scan0, buf, 0, buf.Length);

        bool[] bg = new bool[w * h];
        var q = new Queue<int>(w * 4);

        Func<int, int, bool> isOuterWhite = (x, y) => {
            int p = y * stride + x * 4;
            byte b = buf[p], g = buf[p + 1], r = buf[p + 2], a = buf[p + 3];
            if (a < 16) return true;
            int minC = Math.Min(r, Math.Min(g, b));
            int maxC = Math.Max(r, Math.Max(g, b));
            // Conservative threshold so flood-fill NEVER breaches watercolor ceramic/glass contour
            return (minC >= 242 && (maxC - minC) <= 14);
        };

        // Seed all 4 borders
        for (int x = 0; x < w; x++) {
            if (isOuterWhite(x, 0)) { bg[x] = true; q.Enqueue(x); }
            int idxB = (h - 1) * w + x;
            if (isOuterWhite(x, h - 1)) { bg[idxB] = true; q.Enqueue(idxB); }
        }
        for (int y = 1; y < h - 1; y++) {
            int idxL = y * w;
            if (isOuterWhite(0, y)) { bg[idxL] = true; q.Enqueue(idxL); }
            int idxR = y * w + (w - 1);
            if (isOuterWhite(w - 1, y)) { bg[idxR] = true; q.Enqueue(idxR); }
        }

        int[] dx4 = { 1, -1, 0, 0 };
        int[] dy4 = { 0, 0, 1, -1 };
        int removedCount = 0;

        while (q.Count > 0) {
            int cur = q.Dequeue();
            int cx = cur % w;
            int cy = cur / w;
            removedCount++;
            for (int k = 0; k < 4; k++) {
                int nx = cx + dx4[k];
                int ny = cy + dy4[k];
                if (nx >= 0 && nx < w && ny >= 0 && ny < h) {
                    int nIdx = ny * w + nx;
                    if (!bg[nIdx] && isOuterWhite(nx, ny)) {
                        bg[nIdx] = true;
                        q.Enqueue(nIdx);
                    }
                }
            }
        }

        // Clear exterior background pixels
        for (int y = 0; y < h; y++) {
            int row = y * stride;
            for (int x = 0; x < w; x++) {
                if (bg[y * w + x]) {
                    int p = row + x * 4;
                    buf[p] = 0; buf[p + 1] = 0; buf[p + 2] = 0; buf[p + 3] = 0;
                }
            }
        }

        // Compute distance-from-exterior (up to 4px into the outer contour ONLY) for smooth anti-alias decontamination
        int[] dist = new int[w * h];
        for (int i = 0; i < dist.Length; i++) dist[i] = bg[i] ? 0 : 99;
        var fq = new Queue<int>();
        for (int y = 1; y < h - 1; y++) {
            for (int x = 1; x < w - 1; x++) {
                int idx = y * w + x;
                if (!bg[idx]) {
                    if (bg[idx - 1] || bg[idx + 1] || bg[idx - w] || bg[idx + w]) {
                        dist[idx] = 1;
                        fq.Enqueue(idx);
                    }
                }
            }
        }
        while (fq.Count > 0) {
            int cur = fq.Dequeue();
            int d = dist[cur];
            if (d >= 4) continue;
            int cx = cur % w, cy = cur / w;
            for (int k = 0; k < 4; k++) {
                int nx = cx + dx4[k], ny = cy + dy4[k];
                if (nx >= 0 && nx < w && ny >= 0 && ny < h) {
                    int nIdx = ny * w + nx;
                    if (dist[nIdx] > d + 1) {
                        dist[nIdx] = d + 1;
                        fq.Enqueue(nIdx);
                    }
                }
            }
        }

        // Anti-alias color decontamination on the outer 1..3px fringe ONLY (never touching interior white body!)
        int fringeCleaned = 0;
        for (int y = 0; y < h; y++) {
            int row = y * stride;
            for (int x = 0; x < w; x++) {
                int d = dist[y * w + x];
                if (d >= 1 && d <= 3) {
                    int p = row + x * 4;
                    double b = buf[p], g = buf[p + 1], r = buf[p + 2];
                    double minC = Math.Min(r, Math.Min(g, b));
                    double maxC = Math.Max(r, Math.Max(g, b));
                    double whiteDist = Math.Sqrt((255 - r) * (255 - r) + (255 - g) * (255 - g) + (255 - b) * (255 - b));
                    if (whiteDist < 72.0 && minC > 195.0) {
                        // Smooth alpha ramp; stronger on d=1, gentler on d=3
                        double ramp = (d == 1) ? 68.0 : (d == 2 ? 50.0 : 32.0);
                        double a = Math.Max(0.0, Math.Min(1.0, (whiteDist - 6.0) / ramp));
                        if (a <= 0.02) {
                            buf[p] = 0; buf[p + 1] = 0; buf[p + 2] = 0; buf[p + 3] = 0;
                        } else if (a < 0.99) {
                            // Un-premultiply white background color: C_fg = (C_obs - (1-a)*255) / a
                            double nr = Math.Max(0, Math.Min(255, (r - (1.0 - a) * 255.0) / a));
                            double ng = Math.Max(0, Math.Min(255, (g - (1.0 - a) * 255.0) / a));
                            double nb = Math.Max(0, Math.Min(255, (b - (1.0 - a) * 255.0) / a));
                            buf[p] = (byte)Math.Round(nb);
                            buf[p + 1] = (byte)Math.Round(ng);
                            buf[p + 2] = (byte)Math.Round(nr);
                            buf[p + 3] = (byte)Math.Round(a * 255.0);
                        }
                        fringeCleaned++;
                    }
                }
            }
        }

        // Verify zero interior transparent holes (any alpha==0 pixel NOT reachable from border)
        int interiorHoles = 0;
        for (int i = 0; i < w * h; i++) {
            if (!bg[i]) {
                int y = i / w, x = i % w;
                byte a = buf[y * stride + x * 4 + 3];
                if (a == 0 && dist[i] > 3) interiorHoles++;
            }
        }

        Marshal.Copy(buf, 0, bd.Scan0, buf.Length);
        bmp.UnlockBits(bd);
        return String.Format("bgRemovedPct={0:F1}%;fringePx={1};interiorHoles={2}", 100.0 * removedCount / (w * h), fringeCleaned, interiorHoles);
    }

    private static string MeasureOutputStats(Bitmap bmp) {
        int w = bmp.Width, h = bmp.Height;
        int tot = w * h, trans = 0, semi = 0, wsemi = 0;
        for (int y = 0; y < h; y++) {
            for (int x = 0; x < w; x++) {
                Color c = bmp.GetPixel(x, y);
                if (c.A < 16) trans++;
                else if (c.A < 240) {
                    semi++;
                    if (c.R > 235 && c.G > 235 && c.B > 235) wsemi++;
                }
            }
        }
        return String.Format("outTrans={0:F1}%;outSemi={1:F1}%;outWsemi={2:F2}%", 100.0 * trans / tot, 100.0 * semi / tot, 100.0 * wsemi / tot);
    }
}
"""


# ---------------------------------------------------------------------------
# SVG Sources for Brand Wordmark (Variants A & B), Brand Leaf, and 21 UI Icons
# ---------------------------------------------------------------------------

WORDMARK_PLAIN_SVG = """<svg xmlns="http://www.w3.org/2000/svg" width="900" height="288" viewBox="0 0 300 96">
  <style>
    .word {
      font-family: 'Segoe UI', 'Trebuchet MS', Arial, sans-serif;
      font-weight: 800;
      font-size: 72px;
      letter-spacing: 4px;
      fill: #214E39;
    }
  </style>
  <text x="6" y="70" text-anchor="start" class="word">L&#7840;NG</text>
</svg>"""

WORDMARK_LEAF_SVG = """<svg xmlns="http://www.w3.org/2000/svg" width="900" height="288" viewBox="0 0 300 96">
  <style>
    .word {
      font-family: 'Segoe UI', 'Trebuchet MS', Arial, sans-serif;
      font-weight: 800;
      font-size: 72px;
      letter-spacing: 4px;
      fill: #214E39;
    }
  </style>
  <text x="6" y="72" text-anchor="start" class="word">L&#7840;NG</text>
  <!-- Delicate organic leaf sprouting from upper-right of G (Reference 01 style) -->
  <g transform="translate(212, 8) rotate(12)">
    <path d="M 2 28 C 2 12, 16 2, 34 2 C 33 18, 22 30, 6 30 C 4 30, 2 29, 2 28 Z" fill="#6AA84F"/>
    <path d="M 2 28 C 12 20, 22 12, 33 3 C 23 16, 14 25, 5 29 Z" fill="#2F6B43" opacity="0.55"/>
    <path d="M 0 31 Q 10 21 26 9" fill="none" stroke="#EAF2E1" stroke-width="1.6" stroke-linecap="round" opacity="0.85"/>
  </g>
</svg>"""

BRAND_LEAF_SVG = """<svg xmlns="http://www.w3.org/2000/svg" width="288" height="288" viewBox="0 0 96 96">
  <g transform="translate(10, 12)">
    <path d="M 8 68 C 8 30, 38 6, 76 6 C 74 44, 48 72, 16 72 C 11 72, 8 70, 8 68 Z" fill="#6AA84F"/>
    <path d="M 8 68 C 30 48, 52 28, 74 8 C 52 38, 32 58, 14 70 Z" fill="#214E39" opacity="0.45"/>
    <path d="M 4 74 Q 28 50 62 20" fill="none" stroke="#F7F5EE" stroke-width="3.2" stroke-linecap="round" opacity="0.9"/>
  </g>
</svg>"""


def _icon_svg(inner: str) -> str:
    return (
        '<svg xmlns="http://www.w3.org/2000/svg" width="192" height="192" viewBox="0 0 24 24" '
        'fill="none" stroke="#FFFFFF" stroke-width="1.95" stroke-linecap="round" stroke-linejoin="round">'
        f"{inner}</svg>"
    )


UI_ICONS_SVG: dict[str, str] = {
    # 3 real tabs (outline + fill)
    "tab-home": _icon_svg(
        '<path d="M3.5 10.5L12 3.5l8.5 7"/><path d="M5.5 9.5V19a1.5 1.5 0 0 0 1.5 1.5h10A1.5 1.5 0 0 0 18.5 19V9.5"/>'
        '<path d="M9.5 20.5v-5.5a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v5.5"/>'
    ),
    "tab-home-fill": _icon_svg(
        '<path d="M3.5 10.5L12 3.5l8.5 7V19a1.5 1.5 0 0 1-1.5 1.5h-4.5v-5.5a1 1 0 0 0-1-1h-3a1 1 0 0 0-1 1v5.5H5A1.5 1.5 0 0 1 3.5 19v-8.5z" fill="#FFFFFF" stroke="#FFFFFF"/>'
    ),
    "tab-pot": _icon_svg(
        '<path d="M5 10h14v6.5A3.5 3.5 0 0 1 15.5 20h-7A3.5 3.5 0 0 1 5 16.5V10z"/>'
        '<path d="M3 10h18"/><path d="M9.5 6.5h5"/><path d="M12 4.5v2"/><path d="M3 12.5h2M19 12.5h2"/>'
    ),
    "tab-pot-fill": _icon_svg(
        '<path d="M5 10.5h14v6A3.5 3.5 0 0 1 15.5 20h-7A3.5 3.5 0 0 1 5 16.5v-6z" fill="#FFFFFF" stroke="#FFFFFF"/>'
        '<path d="M3.5 9.5h17" stroke-width="2.1"/><path d="M9.5 6.5h5"/><path d="M12 4.5v2"/><path d="M2.8 12.5h2.2M19 12.5h2.2"/>'
    ),
    "tab-user": _icon_svg(
        '<circle cx="12" cy="8" r="3.75"/><path d="M4.5 19.5c1.2-3.4 4-5.2 7.5-5.2s6.3 1.8 7.5 5.2"/>'
    ),
    "tab-user-fill": _icon_svg(
        '<circle cx="12" cy="8" r="3.8" fill="#FFFFFF" stroke="#FFFFFF"/>'
        '<path d="M4.5 19.5c1.1-3.6 3.9-5.3 7.5-5.3s6.4 1.7 7.5 5.3z" fill="#FFFFFF" stroke="#FFFFFF"/>'
    ),
    # 15 core action icons
    "mic": _icon_svg(
        '<rect x="9" y="3" width="6" height="10.5" rx="3"/><path d="M5.5 10.5a6.5 6.5 0 0 0 13 0"/>'
        '<path d="M12 17v3.5M8.5 20.5h7"/>'
    ),
    "camera": _icon_svg(
        '<path d="M4 8.5A2 2 0 0 1 6 6.5h2.2l1.3-2h5l1.3 2H18a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-9z"/>'
        '<circle cx="12" cy="13" r="3.4"/>'
    ),
    "keyboard": _icon_svg(
        '<rect x="2.5" y="6" width="19" height="12" rx="2.5"/>'
        '<path d="M6.5 10h.01M10 10h.01M14 10h.01M17.5 10h.01M6.5 13h.01M17.5 13h.01M9 14.5h6"/>'
    ),
    "stop": _icon_svg(
        '<rect x="6" y="6" width="12" height="12" rx="2.5" fill="#FFFFFF" stroke="#FFFFFF"/>'
    ),
    "sparkles": _icon_svg(
        '<path d="M12 3l1.7 5.3L19 10l-5.3 1.7L12 17l-1.7-5.3L5 10l5.3-1.7L12 3z" fill="#FFFFFF" stroke="#FFFFFF" stroke-width="1.4"/>'
        '<path d="M18.5 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2z" fill="#FFFFFF" stroke="none"/>'
        '<path d="M5.5 3.5l.6 1.6 1.6.6-1.6.6-.6 1.6-.6-1.6-1.6-.6 1.6-.6.6-1.6z" fill="#FFFFFF" stroke="none"/>'
    ),
    "sliders": _icon_svg(
        '<path d="M4 7h6M14 7h6M4 12h10M18 12h2M4 17h4M12 17h8"/>'
        '<circle cx="12" cy="7" r="2"/><circle cx="16" cy="12" r="2"/><circle cx="10" cy="17" r="2"/>'
    ),
    "edit": _icon_svg(
        '<path d="M15.8 4.2a2.1 2.1 0 0 1 3 3L8.5 17.5 4 19l1.5-4.5L15.8 4.2z"/>'
    ),
    "check": _icon_svg(
        '<path d="M5 12.5l4.5 4.5L19 7.5" stroke-width="2.3"/>'
    ),
    "close": _icon_svg(
        '<path d="M6 6l12 12M18 6L6 18" stroke-width="2.2"/>'
    ),
    "plus": _icon_svg(
        '<path d="M12 5v14M5 12h14" stroke-width="2.2"/>'
    ),
    "minus": _icon_svg(
        '<path d="M5 12h14" stroke-width="2.2"/>'
    ),
    "chevron-right": _icon_svg(
        '<path d="M9 5.5l6.5 6.5L9 18.5" stroke-width="2.2"/>'
    ),
    "chevron-down": _icon_svg(
        '<path d="M5.5 9l6.5 6.5L18.5 9" stroke-width="2.2"/>'
    ),
    "settings": _icon_svg(
        '<circle cx="12" cy="12" r="3"/>'
        '<path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09c-.66 0-1.25.4-1.51 1z"/>'
    ),
    "torch": _icon_svg(
        '<path d="M13 2L4.5 13.5H12L11 22l8.5-11.5H12L13 2z"/>'
    ),
}


def find_msedge() -> str:
    candidates = [
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
    ]
    for c in candidates:
        if os.path.exists(c):
            return c
    raise RuntimeError("msedge.exe not found; required for vector SVG rasterization on Windows.")


def rasterize_svgs_via_edge(jobs: list[tuple[str, str, int, int, Path]], tmp_dir: Path) -> None:
    """
    Render a list of (name, svg_content, render_w, render_h, out_png_3x_path)
    using a single headless Edge HTML page + canvas PNG dataURLs? No, Edge --screenshot
    per small HTML with --default-background-color=00000000 is crisp, or even faster:
    a single PowerShell-invoked Edge headless call per SVG? Better: render ALL 24 SVGs in ONE
    Edge call? Edge --screenshot only captures viewport. Wait: 24 small SVGs take ~12s total
    if run sequentially, OR we can render them onto ONE sprite sheet in a single Edge call
    and slice cleanly in C#/.NET! That takes < 2 seconds total and has 100% transparent alpha!
    """
    edge = find_msedge()
    # Lay out all SVGs on a single transparent sprite sheet (each cell exact render_w x render_h)
    # Max width = 1080; stack vertically with 8px gap
    placements = []
    cur_y = 0
    max_w = 0
    for name, svg, rw, rh, dst in jobs:
        placements.append((name, svg, 0, cur_y, rw, rh, dst))
        cur_y += rh + 8
        if rw > max_w:
            max_w = rw
    sheet_w = max_w
    sheet_h = cur_y

    divs = []
    for name, svg, x, y, rw, rh, _ in placements:
        b64 = base64.b64encode(svg.encode("utf-8")).decode("ascii")
        divs.append(
            f'<img src="data:image/svg+xml;base64,{b64}" '
            f'style="position:absolute;left:{x}px;top:{y}px;width:{rw}px;height:{rh}px;display:block;"/>'
        )
    html = (
        '<!DOCTYPE html><html><head><meta charset="utf-8">'
        '<style>html,body{margin:0;padding:0;background:transparent;overflow:hidden;}</style>'
        f'</head><body style="width:{sheet_w}px;height:{sheet_h}px;position:relative;">'
        + "".join(divs)
        + "</body></html>"
    )
    html_path = tmp_dir / "svg_sprite.html"
    sheet_png = tmp_dir / "svg_sprite.png"
    profile_dir = tmp_dir / "edge_prof"
    html_path.write_text(html, encoding="utf-8")

    cmd = [
        edge,
        "--headless=new",
        "--disable-gpu",
        "--hide-scrollbars",
        "--default-background-color=00000000",
        "--force-device-scale-factor=1",
        f"--user-data-dir={profile_dir}",
        f"--window-size={sheet_w},{sheet_h}",
        f"--screenshot={sheet_png}",
        html_path.as_uri(),
    ]
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    assert sheet_png.exists(), "Failed to render SVG sprite sheet via Edge headless"

    # Slice sprite sheet and downsample 3x -> 1x via Premultiplied Alpha HighQualityBicubic
    slice_jobs = [
        {"x": x, "y": y, "w": rw, "h": rh, "tw": rw // 3, "th": rh // 3, "dst": str(dst)}
        for _, _, x, y, rw, rh, dst in placements
    ]
    slice_json = tmp_dir / "slice_jobs.json"
    slice_json.write_text(json.dumps(slice_jobs), encoding="utf-8")

    ps_slice = f"""
Add-Type -AssemblyName System.Drawing
$sheet = [System.Drawing.Bitmap]::FromFile('{sheet_png}')
$premul = New-Object System.Drawing.Bitmap($sheet.Width, $sheet.Height, [System.Drawing.Imaging.PixelFormat]::Format32bppPArgb)
$gp = [System.Drawing.Graphics]::FromImage($premul)
$gp.CompositingMode = [System.Drawing.Drawing2D.CompositingMode]::SourceCopy
$gp.DrawImage($sheet, 0, 0, $sheet.Width, $sheet.Height)
$gp.Dispose()
$sheet.Dispose()

$jobs = Get-Content -Raw '{slice_json}' | ConvertFrom-Json
foreach ($j in $jobs) {{
  $dir = [System.IO.Path]::GetDirectoryName($j.dst)
  if (-not (Test-Path $dir)) {{ New-Item -ItemType Directory -Force -Path $dir | Out-Null }}
  $dst = New-Object System.Drawing.Bitmap([int]$j.tw, [int]$j.th, [System.Drawing.Imaging.PixelFormat]::Format32bppPArgb)
  $g = [System.Drawing.Graphics]::FromImage($dst)
  $g.Clear([System.Drawing.Color]::Transparent)
  $g.CompositingMode = [System.Drawing.Drawing2D.CompositingMode]::SourceOver
  $g.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $srcRect = New-Object System.Drawing.Rectangle([int]$j.x, [int]$j.y, [int]$j.w, [int]$j.h)
  $dstRect = New-Object System.Drawing.Rectangle(0, 0, [int]$j.tw, [int]$j.th)
  $g.DrawImage($premul, $dstRect, $srcRect, [System.Drawing.GraphicsUnit]::Pixel)
  $g.Dispose()

  $outBmp = New-Object System.Drawing.Bitmap([int]$j.tw, [int]$j.th, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $go = [System.Drawing.Graphics]::FromImage($outBmp)
  $go.CompositingMode = [System.Drawing.Drawing2D.CompositingMode]::SourceCopy
  $go.DrawImage($dst, 0, 0, [int]$j.tw, [int]$j.th)
  $go.Dispose()
  $dst.Dispose()
  $outBmp.Save($j.dst, [System.Drawing.Imaging.ImageFormat]::Png)
  $outBmp.Dispose()
}}
$premul.Dispose()
"""
    subprocess.run(["powershell", "-NoProfile", "-Command", ps_slice], check=True)


def render_html_screenshot(html: str, out_png: Path, width: int, height: int, tmp_dir: Path) -> None:
    edge = find_msedge()
    html_path = tmp_dir / f"{out_png.stem}.html"
    profile_dir = tmp_dir / f"prof_{out_png.stem}"
    html_path.write_text(html, encoding="utf-8")
    out_png.parent.mkdir(parents=True, exist_ok=True)
    cmd = [
        edge,
        "--headless=new",
        "--disable-gpu",
        "--hide-scrollbars",
        "--force-device-scale-factor=1",
        f"--user-data-dir={profile_dir}",
        f"--window-size={width},{height}",
        f"--screenshot={out_png}",
        html_path.as_uri(),
    ]
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    assert out_png.exists(), f"Failed to render preview: {out_png}"


def _img_data_uri(path: Path) -> str:
    return "data:image/png;base64," + base64.b64encode(path.read_bytes()).decode("ascii")


PHASE_2D1_RASTER_JOBS = [
    # 8 Phase 2B samples
    (SAMPLES_DIR / "01-pho-bo.png", OUT_ROOT / "dishes" / "pho-bo.png", "square_centered", 256, 256, False),
    (SAMPLES_DIR / "02-uc-ga.png", OUT_ROOT / "ingredients" / "chicken-breast.png", "square_centered", 256, 256, False),
    (SAMPLES_DIR / "03-trung.png", OUT_ROOT / "ingredients" / "eggs.png", "square_centered", 256, 256, False),
    (SAMPLES_DIR / "04-com-trang.png", OUT_ROOT / "ingredients" / "white-rice.png", "square_centered", 256, 256, False),
    (SAMPLES_DIR / "05-chuoi.png", OUT_ROOT / "ingredients" / "banana.png", "square_centered", 256, 256, False),
    (SAMPLES_DIR / "06-thit-kho-trung.png", OUT_ROOT / "pots" / "thit-kho-trung.png", "square_centered", 256, 256, False),
    (SAMPLES_DIR / "07-phong-canh-ruong-bac-thang.png", OUT_ROOT / "editorial" / "hero-rice-terrace.png", "hero_landscape", 600, 320, False),
    (SAMPLES_DIR / "08-canh-la-trang-tri.png", OUT_ROOT / "decorations" / "botanical-sprig.png", "full_frame", 256, 256, False),
    # 10 Phase 2C Batch 1
    (RAW_P1_DIR / "dishes" / "bun-bo-hue.png", OUT_ROOT / "dishes" / "bun-bo-hue.png", "square_centered", 256, 256, False),
    (RAW_P1_DIR / "dishes" / "com-tam.png", OUT_ROOT / "dishes" / "com-tam.png", "square_centered", 256, 256, False),
    (RAW_P1_DIR / "dishes" / "com-ga.png", OUT_ROOT / "dishes" / "com-ga.png", "square_centered", 256, 256, False),
    (RAW_P1_DIR / "dishes" / "banh-mi-thit.png", OUT_ROOT / "dishes" / "banh-mi-thit.png", "square_centered", 256, 256, False),
    (RAW_P1_DIR / "dishes" / "tra-da.png", OUT_ROOT / "dishes" / "tra-da.png", "square_centered", 256, 256, False),
    (RAW_P1_DIR / "editorial" / "voice-village-footer.png", OUT_ROOT / "editorial" / "voice-village-footer.png", "voice_footer", 800, 280, False),
    (RAW_P1_DIR / "brand" / "avatar-nature.png", OUT_ROOT / "brand" / "avatar-nature.png", "full_frame", 256, 256, True),
    (RAW_P1_DIR / "fallbacks" / "meal-bowl.png", OUT_ROOT / "fallbacks" / "meal-bowl.png", "floodfill_square", 256, 256, False),
    (RAW_P1_DIR / "fallbacks" / "packaged-item.png", OUT_ROOT / "fallbacks" / "packaged-item.png", "floodfill_square", 256, 256, False),
    (RAW_P1_DIR / "fallbacks" / "veg-basket.png", OUT_ROOT / "fallbacks" / "veg-basket.png", "square_centered", 256, 256, False),
]

PHASE_2D2_RASTER_JOBS = [
    # Batch 2 (10)
    ("Batch 2", RAW_P1_DIR / "ingredients" / "chicken-breast-cooked.png", OUT_ROOT / "ingredients" / "chicken-breast-cooked.png"),
    ("Batch 2", RAW_P1_DIR / "ingredients" / "chicken-drumstick.png", OUT_ROOT / "ingredients" / "chicken-drumstick.png"),
    ("Batch 2", RAW_P1_DIR / "ingredients" / "pork-belly.png", OUT_ROOT / "ingredients" / "pork-belly.png"),
    ("Batch 2", RAW_P1_DIR / "ingredients" / "pork-cooked.png", OUT_ROOT / "ingredients" / "pork-cooked.png"),
    ("Batch 2", RAW_P1_DIR / "ingredients" / "pork-lean.png", OUT_ROOT / "ingredients" / "pork-lean.png"),
    ("Batch 2", RAW_P1_DIR / "ingredients" / "beef.png", OUT_ROOT / "ingredients" / "beef.png"),
    ("Batch 2", RAW_P1_DIR / "ingredients" / "beef-cooked.png", OUT_ROOT / "ingredients" / "beef-cooked.png"),
    ("Batch 2", RAW_P1_DIR / "ingredients" / "egg-fried.png", OUT_ROOT / "ingredients" / "egg-fried.png"),
    ("Batch 2", RAW_P1_DIR / "ingredients" / "tofu.png", OUT_ROOT / "ingredients" / "tofu.png"),
    ("Batch 2", RAW_P1_DIR / "fallbacks" / "protein-group.png", OUT_ROOT / "fallbacks" / "protein-group.png"),
    # Batch 3 (11)
    ("Batch 3", RAW_P1_DIR / "ingredients" / "fish-white-fillet.png", OUT_ROOT / "ingredients" / "fish-white-fillet.png"),
    ("Batch 3", RAW_P1_DIR / "ingredients" / "salmon.png", OUT_ROOT / "ingredients" / "salmon.png"),
    ("Batch 3", RAW_P1_DIR / "ingredients" / "fish-whole.png", OUT_ROOT / "ingredients" / "fish-whole.png"),
    ("Batch 3", RAW_P1_DIR / "ingredients" / "canned-tuna.png", OUT_ROOT / "ingredients" / "canned-tuna.png"),
    ("Batch 3", RAW_P1_DIR / "ingredients" / "shrimp.png", OUT_ROOT / "ingredients" / "shrimp.png"),
    ("Batch 3", RAW_P1_DIR / "ingredients" / "rice-grain.png", OUT_ROOT / "ingredients" / "rice-grain.png"),
    ("Batch 3", RAW_P1_DIR / "ingredients" / "fresh-noodles.png", OUT_ROOT / "ingredients" / "fresh-noodles.png"),
    ("Batch 3", RAW_P1_DIR / "ingredients" / "sweet-potato.png", OUT_ROOT / "ingredients" / "sweet-potato.png"),
    ("Batch 3", RAW_P1_DIR / "ingredients" / "oats.png", OUT_ROOT / "ingredients" / "oats.png"),
    ("Batch 3", RAW_P1_DIR / "ingredients" / "bread.png", OUT_ROOT / "ingredients" / "bread.png"),
    ("Batch 3", RAW_P1_DIR / "fallbacks" / "carb-group.png", OUT_ROOT / "fallbacks" / "carb-group.png"),
    # Batch 4A (9)
    ("Batch 4A", RAW_P1_DIR / "ingredients" / "guava.png", OUT_ROOT / "ingredients" / "guava.png"),
    ("Batch 4A", RAW_P1_DIR / "ingredients" / "apple.png", OUT_ROOT / "ingredients" / "apple.png"),
    ("Batch 4A", RAW_P1_DIR / "ingredients" / "milk-carton.png", OUT_ROOT / "ingredients" / "milk-carton.png"),
    ("Batch 4A", RAW_P1_DIR / "ingredients" / "yogurt.png", OUT_ROOT / "ingredients" / "yogurt.png"),
    ("Batch 4A", RAW_P1_DIR / "ingredients" / "whey-protein.png", OUT_ROOT / "ingredients" / "whey-protein.png"),
    ("Batch 4A", RAW_P1_DIR / "ingredients" / "peanut-butter.png", OUT_ROOT / "ingredients" / "peanut-butter.png"),
    ("Batch 4A", RAW_P1_DIR / "ingredients" / "leafy-greens.png", OUT_ROOT / "ingredients" / "leafy-greens.png"),
    ("Batch 4A", RAW_P1_DIR / "ingredients" / "leafy-greens-boiled.png", OUT_ROOT / "ingredients" / "leafy-greens-boiled.png"),
    ("Batch 4A", RAW_P1_DIR / "ingredients" / "broccoli.png", OUT_ROOT / "ingredients" / "broccoli.png"),
    # Batch 4B (10)
    ("Batch 4B", RAW_P1_DIR / "ingredients" / "tomato.png", OUT_ROOT / "ingredients" / "tomato.png"),
    ("Batch 4B", RAW_P1_DIR / "ingredients" / "cucumber.png", OUT_ROOT / "ingredients" / "cucumber.png"),
    ("Batch 4B", RAW_P1_DIR / "ingredients" / "cooking-oil.png", OUT_ROOT / "ingredients" / "cooking-oil.png"),
    ("Batch 4B", RAW_P1_DIR / "ingredients" / "fish-sauce.png", OUT_ROOT / "ingredients" / "fish-sauce.png"),
    ("Batch 4B", RAW_P1_DIR / "ingredients" / "seasoning.png", OUT_ROOT / "ingredients" / "seasoning.png"),
    ("Batch 4B", RAW_P1_DIR / "pots" / "ca-kho-to.png", OUT_ROOT / "pots" / "ca-kho-to.png"),
    ("Batch 4B", RAW_P1_DIR / "pots" / "canh-rau.png", OUT_ROOT / "pots" / "canh-rau.png"),
    ("Batch 4B", RAW_P1_DIR / "pots" / "canh-chua.png", OUT_ROOT / "pots" / "canh-chua.png"),
    ("Batch 4B", RAW_P1_DIR / "pots" / "mon-xao.png", OUT_ROOT / "pots" / "mon-xao.png"),
    ("Batch 4B", RAW_P1_DIR / "fallbacks" / "pot-clay.png", OUT_ROOT / "fallbacks" / "pot-clay.png"),
]


def _get_phase_2d1_runtime_paths() -> list[Path]:
    paths = [dst for _, dst, *_ in PHASE_2D1_RASTER_JOBS]
    paths.extend([
        OUT_ROOT / "brand" / "lang-wordmark-plain.png",
        OUT_ROOT / "brand" / "lang-wordmark.png",
        OUT_ROOT / "decorations" / "brand-leaf.png",
    ])
    for icon_name in UI_ICONS_SVG.keys():
        paths.append(OUT_ROOT / "icons" / f"{icon_name}.png")
    return paths


def main() -> None:
    parser = argparse.ArgumentParser(
        description="LẠNG Illustration System V1 — Offline Asset Pipeline (D08/D10 32-bit Lossless)"
    )
    parser.add_argument(
        "--scope",
        choices=["2d2", "2d1", "all"],
        default="2d2",
        help="2d2: only process 40 Batch 2-4B PNGs & preserve 42 Phase 2D.1 runtime PNGs SHA-256 (default); 2d1: Phase 2D.1 only; all: full rebuild.",
    )
    args = parser.parse_args()

    # Build raster job list for selected scope
    raster_jobs: list[tuple[Path, Path, str, int, int, bool]] = []
    if args.scope in ("2d1", "all"):
        raster_jobs.extend(PHASE_2D1_RASTER_JOBS)
    if args.scope in ("2d2", "all"):
        for _, src, dst in PHASE_2D2_RASTER_JOBS:
            raster_jobs.append((src, dst, "square_centered", 256, 256, False))

    # Record SHA-256 of ALL 58 source originals before processing
    all_source_paths = [src for src, *_ in PHASE_2D1_RASTER_JOBS] + [
        src for _, src, _ in PHASE_2D2_RASTER_JOBS
    ]
    source_hashes_before: dict[str, str] = {}
    for src in all_source_paths:
        assert src.exists(), f"Missing source image: {src}"
        source_hashes_before[str(src)] = sha256_file(src)

    # In --scope 2d2, record SHA-256 of ALL 42 existing Phase 2D.1 runtime PNGs to guarantee 0% modification
    preserved_runtime_hashes_before: dict[str, str] = {}
    if args.scope == "2d2":
        for p in _get_phase_2d1_runtime_paths():
            assert p.exists(), f"Missing existing Phase 2D.1 runtime PNG: {p}"
            preserved_runtime_hashes_before[str(p)] = sha256_file(p)

    for _, dst, *_ in raster_jobs:
        dst.parent.mkdir(parents=True, exist_ok=True)

    tmp_dir = Path(tempfile.mkdtemp(prefix=f"lang_assets_{args.scope}_"))
    try:
        # 2. Run C#/.NET raster processing in one PowerShell session
        cs_path = tmp_dir / "LangImageOps.cs"
        cs_path.write_text(CSHARP_HELPER, encoding="utf-8")
        jobs_json = tmp_dir / "raster_jobs.json"
        jobs_json.write_text(
            json.dumps([
                {"src": str(s), "dst": str(d), "mode": m, "tw": tw, "th": th}
                for s, d, m, tw, th, _ in raster_jobs
            ]),
            encoding="utf-8",
        )
        ps_run = f"""
Add-Type -AssemblyName System.Drawing
Add-Type -TypeDefinition (Get-Content -Raw '{cs_path}') -ReferencedAssemblies System.Drawing
$jobs = Get-Content -Raw '{jobs_json}' | ConvertFrom-Json
foreach ($j in $jobs) {{
  $res = [LangImageOps]::ProcessImage($j.src, $j.dst, $j.mode, [int]$j.tw, [int]$j.th)
  Write-Output ("$($j.dst)|$res")
}}
"""
        proc = subprocess.run(["powershell", "-NoProfile", "-Command", ps_run], check=True, capture_output=True, text=True)
        stats_map = {}
        for line in proc.stdout.strip().splitlines():
            if "|" in line:
                k, v = line.split("|", 1)
                stats_map[k.strip()] = v.strip()

        # 3. Lossless PNG optimize processed raster illustrations (D08/D10: 32-bit RGBA Lossless)
        report_rows = []
        total_orig = 0
        total_out_processed = 0
        for src, dst, mode, tw, th, opaque_rgb in raster_jobs:
            orig_sz = src.stat().st_size
            out_sz = optimize_png_lossless(dst, opaque_rgb=opaque_rgb)
            total_orig += orig_sz
            total_out_processed += out_sz
            rel_dst = dst.relative_to(OUT_ROOT).as_posix()
            report_rows.append({
                "src": src.relative_to(REPO_ROOT).as_posix(),
                "dst": rel_dst,
                "mode": mode,
                "size_px": f"{tw}x{th}",
                "orig_kb": round(orig_sz / 1024, 1),
                "out_kb": round(out_sz / 1024, 1),
                "stats": stats_map.get(str(dst), ""),
            })

        # 4. Rasterize SVG vectors only when scope is 2d1 or all
        vector_rows = []
        total_out_vector = 0
        if args.scope in ("2d1", "all"):
            svg_jobs: list[tuple[str, str, int, int, Path]] = [
                ("lang-wordmark-plain", WORDMARK_PLAIN_SVG, 900, 288, OUT_ROOT / "brand" / "lang-wordmark-plain.png"),
                ("lang-wordmark", WORDMARK_LEAF_SVG, 900, 288, OUT_ROOT / "brand" / "lang-wordmark.png"),
                ("brand-leaf", BRAND_LEAF_SVG, 288, 288, OUT_ROOT / "decorations" / "brand-leaf.png"),
            ]
            for icon_name, svg in UI_ICONS_SVG.items():
                svg_jobs.append((f"icon-{icon_name}", svg, 192, 192, OUT_ROOT / "icons" / f"{icon_name}.png"))

            rasterize_svgs_via_edge(svg_jobs, tmp_dir)

            for name, _, rw, rh, dst in svg_jobs:
                out_sz = optimize_png_lossless(dst, opaque_rgb=False)
                total_out_vector += out_sz
                vector_rows.append({
                    "name": name,
                    "dst": dst.relative_to(OUT_ROOT).as_posix(),
                    "size_px": f"{rw // 3}x{rh // 3}",
                    "out_kb": round(out_sz / 1024, 2),
                })

        # 5. Verify SHA-256 of ALL 58 source originals untouched
        for src in all_source_paths:
            assert sha256_file(src) == source_hashes_before[str(src)], f"Original modified: {src}"

        # 6. Verify SHA-256 of ALL 42 Phase 2D.1 runtime PNGs untouched when scope == 2d2
        if args.scope == "2d2":
            for p_str, expected_hash in preserved_runtime_hashes_before.items():
                assert sha256_file(Path(p_str)) == expected_hash, f"Phase 2D.1 runtime PNG modified: {p_str}"

        # 7. Render previews for the selected scope
        if args.scope in ("2d1", "all"):
            render_html_screenshot(
                build_preview1_html(),
                PREVIEWS_DIR / "phase2d1-01-batch1-and-bg-removal.png",
                1280,
                1260,
                tmp_dir,
            )
            render_html_screenshot(
                build_preview2_html(),
                PREVIEWS_DIR / "phase2d1-02-wordmark-and-ui-icons.png",
                1280,
                1060,
                tmp_dir,
            )

        if args.scope in ("2d2", "all"):
            render_html_screenshot(
                build_preview_2d2_grid_html(),
                PREVIEWS_DIR / "phase2d2-01-40-assets-grid.png",
                1400,
                1720,
                tmp_dir,
            )
            render_html_screenshot(
                build_preview_2d2_qa_html(),
                PREVIEWS_DIR / "phase2d2-02-raw-cooked-and-scales.png",
                1320,
                1380,
                tmp_dir,
            )

        # Measure full runtime directory totals after processing
        all_runtime_pngs = sorted(OUT_ROOT.rglob("*.png"))
        total_runtime_bytes = sum(p.stat().st_size for p in all_runtime_pngs)
        preserved_bytes = (
            sum(Path(p).stat().st_size for p in preserved_runtime_hashes_before.keys())
            if args.scope == "2d2"
            else 0
        )

        summary = {
            "scope": args.scope,
            "sources_58_sha256_intact": True,
            "existing_42_runtime_sha256_intact": args.scope == "2d2",
            "processed_raster_count": len(report_rows),
            "processed_vector_count": len(vector_rows),
            "total_runtime_png_count": len(all_runtime_pngs),
            "preserved_42_kb": round(preserved_bytes / 1024, 1),
            "processed_raster_orig_kb": round(total_orig / 1024, 1),
            "processed_raster_out_kb": round(total_out_processed / 1024, 1),
            "processed_vector_out_kb": round(total_out_vector / 1024, 1),
            "total_runtime_kb": round(total_runtime_bytes / 1024, 1),
            "total_runtime_mb": round(total_runtime_bytes / (1024 * 1024), 2),
            "processed": report_rows,
        }
        print(json.dumps(summary, ensure_ascii=False, indent=2))
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)


def build_preview1_html() -> str:
    mb_orig = _img_data_uri(RAW_P1_DIR / "fallbacks" / "meal-bowl.png")
    mb_proc = _img_data_uri(OUT_ROOT / "fallbacks" / "meal-bowl.png")
    pk_orig = _img_data_uri(RAW_P1_DIR / "fallbacks" / "packaged-item.png")
    pk_proc = _img_data_uri(OUT_ROOT / "fallbacks" / "packaged-item.png")

    dishes = [
        ("Bún bò Huế", "dishes/bun-bo-hue.png"),
        ("Cơm tấm", "dishes/com-tam.png"),
        ("Cơm gà", "dishes/com-ga.png"),
        ("Bánh mì thịt", "dishes/banh-mi-thit.png"),
        ("Trà đá", "dishes/tra-da.png"),
        ("Rổ rau củ (Fallback)", "fallbacks/veg-basket.png"),
    ]
    dish_cards = "".join(
        f"""<div class="dish-card">
          <div class="sizes">
            <img src="{_img_data_uri(OUT_ROOT / p)}" width="64" height="64"/>
            <img src="{_img_data_uri(OUT_ROOT / p)}" width="48" height="48"/>
            <img src="{_img_data_uri(OUT_ROOT / p)}" width="32" height="32"/>
          </div>
          <div class="label">{label}</div>
        </div>"""
        for label, p in dishes
    )
    av_uri = _img_data_uri(OUT_ROOT / "brand" / "avatar-nature.png")
    vf_uri = _img_data_uri(OUT_ROOT / "editorial" / "voice-village-footer.png")
    hf_uri = _img_data_uri(OUT_ROOT / "editorial" / "hero-rice-terrace.png")

    return f"""<!DOCTYPE html><html><head><meta charset="utf-8"><style>
    body{{margin:0;padding:28px;background:#F7F5EE;color:#263D2E;font-family:'Segoe UI',sans-serif;}}
    h1{{margin:0 0 6px;font-size:22px;color:#214E39;}}
    .sub{{font-size:13px;color:#5B6D61;margin-bottom:18px;}}
    h2{{margin:20px 0 10px;font-size:15px;color:#214E39;border-bottom:1px solid #DCE8D2;padding-bottom:5px;}}
    .grid-bg{{display:grid;grid-template-columns:1fr 1fr;gap:16px;}}
    .panel{{background:#FCFBF7;border:1px solid #E5E1D6;border-radius:16px;padding:14px;}}
    .panel-title{{font-weight:700;font-size:13px;margin-bottom:10px;}}
    .swatches{{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;}}
    .sw{{border-radius:12px;padding:10px;display:flex;flex-direction:column;align-items:center;gap:6px;border:1px solid rgba(38,61,46,0.1);}}
    .sw span{{font-size:11px;font-weight:600;}}
    .sw-ivory{{background:#F7F5EE;}}
    .sw-surface{{background:#FCFBF7;}}
    .sw-forest{{background:#214E39;color:#F7F5EE;}}
    .dish-grid{{display:grid;grid-template-columns:repeat(6,1fr);gap:12px;}}
    .dish-card{{background:#FCFBF7;border:1px solid #E5E1D6;border-radius:14px;padding:12px 8px;text-align:center;}}
    .sizes{{display:flex;align-items:flex-end;justify-content:center;gap:6px;height:68px;margin-bottom:6px;}}
    .label{{font-size:12px;font-weight:600;color:#263D2E;}}
    .ed-grid{{display:grid;grid-template-columns:1fr 2fr;gap:16px;margin-top:12px;}}
    .avatar-row{{display:flex;align-items:center;gap:18px;margin-top:12px;}}
    .av{{border-radius:50%;object-fit:cover;border:2px solid #DCE8D2;}}
    .voice-box{{background:#FCFBF7;border:1px solid #E5E1D6;border-radius:20px;overflow:hidden;position:relative;height:310px;display:flex;flex-direction:column;justify-content:flex-end;}}
    .voice-overlay{{position:absolute;top:14px;left:16px;right:16px;z-index:2;}}
    .pill{{display:inline-block;background:#FCFBF7;border:1px solid #DCE8D2;border-radius:999px;padding:8px 18px;font-size:12px;color:#5B6D61;box-shadow:0 2px 6px rgba(33,78,57,0.06);}}
    </style></head><body>
    <h1>Phase 2D.1 — Kiểm Chứng Tách Nền Fallback & 10 Ảnh Batch 1 (PNG 32-bit Lossless)</h1>
    <div class="sub">Border-Seeded Flood-Fill + Anti-Alias Color Decontamination (bảo toàn thân hũ trắng & miệng bát gốm) · D08 Lossless · D09 Voice Footer 800×280px</div>

    <h2>1. Đối chiếu Trước / Sau Tách Nền — meal-bowl.png & packaged-item.png (trên #F7F5EE, #FCFBF7 và #214E39)</h2>
    <div class="grid-bg">
      <div class="panel">
        <div class="panel-title">fallbacks/meal-bowl.png (2048×2048 → 256×256)</div>
        <div class="swatches">
          <div class="sw sw-ivory"><img src="{mb_orig}" width="96" height="96"/><span>Trước (#F7F5EE)</span></div>
          <div class="sw sw-ivory"><img src="{mb_proc}" width="96" height="96"/><span>Sau (#F7F5EE)</span></div>
          <div class="sw sw-surface"><img src="{mb_proc}" width="96" height="96"/><span>Sau (#FCFBF7)</span></div>
          <div class="sw sw-forest"><img src="{mb_proc}" width="96" height="96"/><span>Sau (#214E39)</span></div>
        </div>
      </div>
      <div class="panel">
        <div class="panel-title">fallbacks/packaged-item.png (2048×2048 → 256×256)</div>
        <div class="swatches">
          <div class="sw sw-ivory"><img src="{pk_orig}" width="96" height="96"/><span>Trước (#F7F5EE)</span></div>
          <div class="sw sw-ivory"><img src="{pk_proc}" width="96" height="96"/><span>Sau (#F7F5EE)</span></div>
          <div class="sw sw-surface"><img src="{pk_proc}" width="96" height="96"/><span>Sau (#FCFBF7)</span></div>
          <div class="sw sw-forest"><img src="{pk_proc}" width="96" height="96"/><span>Sau (#214E39)</span></div>
        </div>
      </div>
    </div>

    <h2>2. 5 Món Việt & Fallback Rau Củ Batch 1 (hiển thị 64dp · 48dp · 32dp trên Surface #FCFBF7)</h2>
    <div class="dish-grid">{dish_cards}</div>

    <h2>3. Avatar Thiên Nhiên Full-Bleed (Khung Tròn) & Phong Cảnh Voice Footer (D09 · 800×280px, 0% kéo giãn)</h2>
    <div class="ed-grid">
      <div class="panel">
        <div class="panel-title">brand/avatar-nature.png (256×256 full-bleed)</div>
        <div class="avatar-row">
          <div style="text-align:center"><img class="av" src="{av_uri}" width="72" height="72"/><div class="label">72dp</div></div>
          <div style="text-align:center"><img class="av" src="{av_uri}" width="56" height="56"/><div class="label">56dp (Profile)</div></div>
          <div style="text-align:center"><img class="av" src="{av_uri}" width="38" height="38"/><div class="label">38dp (Home)</div></div>
        </div>
        <div style="margin-top:14px;border-top:1px solid #E5E1D6;padding-top:10px;">
          <div class="panel-title">editorial/hero-rice-terrace.png (600×320px)</div>
          <div style="background:#F7F5EE;border-radius:12px;padding:6px;display:flex;justify-content:flex-end;">
            <img src="{hf_uri}" style="width:220px;height:117px;object-fit:contain;"/>
          </div>
        </div>
      </div>
      <div class="panel">
        <div class="panel-title">editorial/voice-village-footer.png (800×280px — giữ nguyên mái cổng làng & rặng tre, 0% kéo giãn)</div>
        <div class="voice-box">
          <div class="voice-overlay">
            <div style="font-size:12px;color:#5B6D61;margin-bottom:8px;">Mô phỏng đặt sát đáy Bottom Sheet (chỉ trang trí, pointerEvents="none")</div>
            <div class="pill">Hoặc nhập bằng văn bản ›</div>
          </div>
          <img src="{vf_uri}" style="width:100%;height:auto;display:block;"/>
        </div>
      </div>
    </div>
    </body></html>"""


def build_preview2_html() -> str:
    wm_a = _img_data_uri(OUT_ROOT / "brand" / "lang-wordmark-plain.png")
    wm_b = _img_data_uri(OUT_ROOT / "brand" / "lang-wordmark.png")
    leaf = _img_data_uri(OUT_ROOT / "decorations" / "brand-leaf.png")

    icon_cells = []
    for name in UI_ICONS_SVG.keys():
        uri = _img_data_uri(OUT_ROOT / "icons" / f"{name}.png")
        is_fill = name.endswith("-fill")
        bg = "#214E39" if is_fill else "#5B6D61"
        icon_cells.append(
            f"""<div class="ic-card">
              <div class="ic-badge" style="background:{bg};">
                <img src="{uri}" width="24" height="24"/>
              </div>
              <div class="ic-name">{name}</div>
            </div>"""
        )

    return f"""<!DOCTYPE html><html><head><meta charset="utf-8"><style>
    body{{margin:0;padding:28px;background:#F7F5EE;color:#263D2E;font-family:'Segoe UI',sans-serif;}}
    h1{{margin:0 0 6px;font-size:22px;color:#214E39;}}
    .sub{{font-size:13px;color:#5B6D61;margin-bottom:18px;}}
    h2{{margin:18px 0 10px;font-size:15px;color:#214E39;border-bottom:1px solid #DCE8D2;padding-bottom:5px;}}
    .wm-grid{{display:grid;grid-template-columns:1fr 1fr;gap:16px;}}
    .card{{background:#FCFBF7;border:1px solid #E5E1D6;border-radius:16px;padding:16px;}}
    .card-title{{font-weight:700;font-size:14px;margin-bottom:12px;color:#214E39;}}
    .wm-row{{display:flex;align-items:center;justify-content:space-between;padding:10px 14px;border-radius:12px;margin-bottom:8px;border:1px solid #E5E1D6;}}
    .wm-ivory{{background:#F7F5EE;}}
    .wm-surface{{background:#FCFBF7;}}
    .sz-tag{{font-size:12px;font-weight:600;color:#5B6D61;}}
    .ic-grid{{display:grid;grid-template-columns:repeat(7,1fr);gap:10px;}}
    .ic-card{{background:#FCFBF7;border:1px solid #E5E1D6;border-radius:12px;padding:10px 6px;display:flex;flex-direction:column;align-items:center;gap:7px;}}
    .ic-badge{{width:42px;height:42px;border-radius:12px;display:flex;align-items:center;justify-content:center;}}
    .ic-name{{font-size:11px;font-weight:600;color:#263D2E;text-align:center;}}
    </style></head><body>
    <h1>Phase 2D.1 — Preview Wordmark LẠNG (2 Biến Thể) & Bộ 21 UI Icons Monoline</h1>
    <div class="sub">Chính tả chuẩn: LẠNG (dấu nặng dưới A) · Forest Green #214E39 · 3× Supersampled PNG 32-bit Lossless · UI Icons 64×64 #FFFFFF dùng tintColor</div>

    <h2>1. Wordmark LẠNG — So Sánh Biến Thể A (Thuần Typography) vs Biến Thể B (Typography + Mầm Lá Hữu Cơ)</h2>
    <div class="wm-grid">
      <div class="card">
        <div class="card-title">Biến thể A — Thuần Typography (brand/lang-wordmark-plain.png)</div>
        <div class="wm-row wm-ivory"><img src="{wm_a}" height="36"/><span class="sz-tag">36 dp (Splash / Login)</span></div>
        <div class="wm-row wm-ivory"><img src="{wm_a}" height="28"/><span class="sz-tag">28 dp (Home Header)</span></div>
        <div class="wm-row wm-surface"><img src="{wm_a}" height="24"/><span class="sz-tag">24 dp (Compact Header)</span></div>
      </div>
      <div class="card">
        <div class="card-title">Biến thể B — Typography + Mầm Lá Hữu Cơ (brand/lang-wordmark.png)</div>
        <div class="wm-row wm-ivory"><img src="{wm_b}" height="36"/><span class="sz-tag">36 dp (Splash / Login)</span></div>
        <div class="wm-row wm-ivory"><img src="{wm_b}" height="28"/><span class="sz-tag">28 dp (Home Header)</span></div>
        <div class="wm-row wm-surface"><img src="{wm_b}" height="24"/><span class="sz-tag">24 dp (Compact Header)</span></div>
      </div>
    </div>
    <div style="margin-top:10px;display:flex;align-items:center;gap:12px;background:#FCFBF7;border:1px solid #E5E1D6;border-radius:12px;padding:10px 14px;">
      <img src="{leaf}" width="32" height="32"/>
      <span style="font-size:12px;color:#5B6D61;"><strong>decorations/brand-leaf.png (96×96px):</strong> Mầm lá độc lập phục vụ trang trí nhẹ hoặc splash accent. Logo chỉ chính thức khóa thương hiệu sau khi Chủ dự án phê duyệt preview này.</span>
    </div>

    <h2>2. Toàn Bộ 21 UI Icons Chức Năng (Monoline 64×64px #FFFFFF — Nền đậm #214E39 cho trạng thái Active Fill)</h2>
    <div class="ic-grid">{"".join(icon_cells)}</div>
    </body></html>"""


def build_preview_2d2_grid_html() -> str:
    p0_refs = [
        ("01-pho-bo (P0)", OUT_ROOT / "dishes" / "pho-bo.png"),
        ("02-uc-ga raw (P0)", OUT_ROOT / "ingredients" / "chicken-breast.png"),
        ("03-trung (P0)", OUT_ROOT / "ingredients" / "eggs.png"),
        ("04-com-trang (P0)", OUT_ROOT / "ingredients" / "white-rice.png"),
        ("05-chuoi (P0)", OUT_ROOT / "ingredients" / "banana.png"),
        ("06-thit-kho (P0)", OUT_ROOT / "pots" / "thit-kho-trung.png"),
    ]
    ref_cards = "".join(
        f'<div class="ref-card"><img src="{_img_data_uri(p)}" width="52" height="52"/><div class="name">{lbl}</div></div>'
        for lbl, p in p0_refs
    )

    sections = []
    for batch_name in ("Batch 2", "Batch 3", "Batch 4A", "Batch 4B"):
        items = [(src, dst) for b, src, dst in PHASE_2D2_RASTER_JOBS if b == batch_name]
        cards = []
        for _, dst in items:
            u = _img_data_uri(dst)
            kb = round(dst.stat().st_size / 1024, 1)
            cards.append(
                f"""<div class="card">
                  <div class="swatches">
                    <div class="sw ivory"><img src="{u}" width="58" height="58"/></div>
                    <div class="sw surface"><img src="{u}" width="48" height="48"/></div>
                    <div class="sw forest"><img src="{u}" width="44" height="44"/></div>
                    <div class="sw surface"><img src="{u}" width="32" height="32"/></div>
                  </div>
                  <div class="name">{dst.stem}</div>
                  <div class="meta">256×256 · {kb} KB (Lossless)</div>
                </div>"""
            )
        sections.append(f'<h2>{batch_name} ({len(items)} PNG runtime)</h2><div class="grid">{"".join(cards)}</div>')

    return f"""<!DOCTYPE html><html><head><meta charset="utf-8"><style>
    body{{margin:0;padding:20px;background:#F7F5EE;color:#263D2E;font-family:'Segoe UI',sans-serif;}}
    h1{{margin:0 0 6px;font-size:20px;color:#214E39;}}
    .sub{{font-size:12px;color:#5D7064;margin-bottom:14px;}}
    h2{{margin:14px 0 8px;font-size:14px;color:#214E39;border-bottom:1px solid #DCE8D2;padding-bottom:4px;}}
    .ref-row{{display:flex;gap:10px;margin-bottom:10px;}}
    .ref-card{{background:#FCFBF7;border:1px solid #E5E1D5;border-radius:12px;padding:8px 12px;text-align:center;flex:1;}}
    .grid{{display:grid;grid-template-columns:repeat(5, 1fr);gap:8px;}}
    .card{{background:#FCFBF7;border:1px solid #E5E1D5;border-radius:12px;padding:8px;text-align:center;}}
    .swatches{{display:flex;align-items:center;justify-content:center;gap:4px;margin-bottom:4px;}}
    .sw{{border-radius:8px;padding:3px;display:flex;align-items:center;justify-content:center;}}
    .ivory{{background:#F7F5EE;}}
    .surface{{background:#FCFBF7;border:1px solid #EFECE2;}}
    .forest{{background:#214E39;}}
    .name{{font-size:11px;font-weight:700;color:#263D2E;}}
    .meta{{font-size:9.5px;color:#5D7064;margin-top:2px;}}
    </style></head><body>
    <h1>Phase 2D.2 — Preview 40 PNG Runtime Mới (Batch 2–4B · 32-bit Lossless D10)</h1>
    <div class="sub">Chính file PNG runtime trong apps/mobile/assets/illustrations/ trên 3 nền (#F7F5EE · #FCFBF7 · #214E39) và 4 cỡ (58 / 48 / 44 / 32dp) đối chiếu 6 mẫu chuẩn Phase 2D.1.</div>
    <div class="ref-row">{ref_cards}</div>
    {"".join(sections)}
    </body></html>"""


def build_preview_2d2_qa_html() -> str:
    pairs = [
        ("Ức gà Sống vs Chín", "ingredients/chicken-breast.png", "Sống (P0)", "ingredients/chicken-breast-cooked.png", "Chín (Batch 2)"),
        ("Thịt ba chỉ Sống vs Chín", "ingredients/pork-belly.png", "Sống (Batch 2)", "ingredients/pork-cooked.png", "Chín (Batch 2)"),
        ("Thịt bò Sống vs Chín", "ingredients/beef.png", "Sống (Batch 2)", "ingredients/beef-cooked.png", "Chín (Batch 2)"),
        ("Trứng luộc vs Ốp la", "ingredients/eggs.png", "Nguyên/Luộc (P0)", "ingredients/egg-fried.png", "Ốp la (Batch 2)"),
        ("Gạo tẻ Sống vs Cơm Chín", "ingredients/rice-grain.png", "Gạo sống (Batch 3)", "ingredients/white-rice.png", "Cơm chín (P0)"),
        ("Rau lá Sống vs Luộc Chín", "ingredients/leafy-greens.png", "Rau sống (Batch 4A)", "ingredients/leafy-greens-boiled.png", "Rau luộc (Batch 4A)"),
    ]
    pair_cards = "".join(
        f"""<div class="pair-card">
          <div class="pair-title">{title}</div>
          <div class="pair-row">
            <div class="pair-col"><img src="{_img_data_uri(OUT_ROOT / p1)}" width="56" height="56"/><span>{l1}</span></div>
            <div class="vs">vs</div>
            <div class="pair-col"><img src="{_img_data_uri(OUT_ROOT / p2)}" width="56" height="56"/><span>{l2}</span></div>
          </div>
        </div>"""
        for title, p1, l1, p2, l2 in pairs
    )

    fallbacks = [
        ("fallback_protein_group", "fallbacks/protein-group.png"),
        ("fallback_carb_group", "fallbacks/carb-group.png"),
        ("fallback_pot_clay", "fallbacks/pot-clay.png"),
    ]
    fb_cards = "".join(
        f"""<div class="fb-card">
          <div class="pair-title">{fid}</div>
          <div class="fb-swatches">
            <div class="sw ivory"><img src="{_img_data_uri(OUT_ROOT / rel)}" width="56" height="56"/><span>#F7F5EE</span></div>
            <div class="sw surface"><img src="{_img_data_uri(OUT_ROOT / rel)}" width="56" height="56"/><span>#FCFBF7</span></div>
            <div class="sw forest"><img src="{_img_data_uri(OUT_ROOT / rel)}" width="56" height="56"/><span style="color:#F7F5EE;">#214E39</span></div>
          </div>
        </div>"""
        for fid, rel in fallbacks
    )

    pots = [
        ("pot_thit_kho_trung (P0)", "pots/thit-kho-trung.png"),
        ("pot_ca_kho_to", "pots/ca-kho-to.png"),
        ("pot_canh_rau", "pots/canh-rau.png"),
        ("pot_canh_chua", "pots/canh-chua.png"),
        ("pot_mon_xao", "pots/mon-xao.png"),
        ("fallback_pot_clay", "fallbacks/pot-clay.png"),
    ]
    pot_cards = "".join(
        f'<div class="pot-card"><img src="{_img_data_uri(OUT_ROOT / rel)}" width="58" height="58"/><div class="name">{lbl}</div></div>'
        for lbl, rel in pots
    )

    scale_assets = [
        ("Ức gà chín", "ingredients/chicken-breast-cooked.png"),
        ("Cá hồi", "ingredients/salmon.png"),
        ("Gạo tẻ", "ingredients/rice-grain.png"),
        ("Sữa tươi", "ingredients/milk-carton.png"),
        ("Cá kho tộ", "pots/ca-kho-to.png"),
    ]
    scale_rows = "".join(
        f"""<div class="scale-row">
          <div class="scale-lbl">{lbl}</div>
          {"".join(f'<div class="scale-cell"><img src="{_img_data_uri(OUT_ROOT / rel)}" width="{sz}" height="{sz}"/><span>{sz}dp</span></div>' for sz in (32, 44, 48, 52, 58))}
        </div>"""
        for lbl, rel in scale_assets
    )

    return f"""<!DOCTYPE html><html><head><meta charset="utf-8"><style>
    body{{margin:0;padding:22px;background:#F7F5EE;color:#263D2E;font-family:'Segoe UI',sans-serif;}}
    h1{{margin:0 0 6px;font-size:20px;color:#214E39;}}
    .sub{{font-size:12px;color:#5D7064;margin-bottom:14px;}}
    h2{{margin:16px 0 8px;font-size:14px;color:#214E39;border-bottom:1px solid #DCE8D2;padding-bottom:4px;}}
    .pair-grid{{display:grid;grid-template-columns:repeat(3, 1fr);gap:10px;}}
    .pair-card{{background:#FCFBF7;border:1px solid #E5E1D5;border-radius:14px;padding:10px;}}
    .pair-title{{font-size:12px;font-weight:700;color:#214E39;margin-bottom:8px;text-align:center;}}
    .pair-row{{display:flex;align-items:center;justify-content:space-around;}}
    .pair-col{{display:flex;flex-direction:column;align-items:center;gap:4px;font-size:10.5px;color:#5D7064;}}
    .vs{{font-size:11px;font-weight:800;color:#5D7064;}}
    .fb-grid{{display:grid;grid-template-columns:repeat(3, 1fr);gap:10px;}}
    .fb-card{{background:#FCFBF7;border:1px solid #E5E1D5;border-radius:14px;padding:10px;}}
    .fb-swatches{{display:flex;justify-content:space-between;gap:6px;}}
    .sw{{flex:1;border-radius:10px;padding:8px 4px;display:flex;flex-direction:column;align-items:center;gap:4px;font-size:10px;}}
    .ivory{{background:#F7F5EE;border:1px solid #E5E1D5;}}
    .surface{{background:#FCFBF7;border:1px solid #E5E1D5;}}
    .forest{{background:#214E39;}}
    .pot-grid{{display:grid;grid-template-columns:repeat(6, 1fr);gap:10px;}}
    .pot-card{{background:#FCFBF7;border:1px solid #E5E1D5;border-radius:14px;padding:10px 6px;text-align:center;}}
    .name{{font-size:10.5px;font-weight:700;color:#263D2E;margin-top:4px;}}
    .scale-wrap{{background:#FCFBF7;border:1px solid #E5E1D5;border-radius:14px;padding:12px;display:flex;flex-direction:column;gap:8px;}}
    .scale-row{{display:flex;align-items:flex-end;gap:18px;border-bottom:1px solid #EFECE2;padding-bottom:6px;}}
    .scale-row:last-child{{border-bottom:none;padding-bottom:0;}}
    .scale-lbl{{width:110px;font-size:12px;font-weight:700;color:#214E39;align-self:center;}}
    .scale-cell{{display:flex;flex-direction:column;align-items:center;gap:3px;font-size:10px;color:#5D7064;}}
    </style></head><body>
    <h1>Phase 2D.2 — Đối Chiếu Sống/Chín, 3 Fallback Mới (3 Nền), 5 Món Nồi & Thang 32–58dp</h1>
    <div class="sub">Chính các file PNG runtime sau xử lý tại apps/mobile/assets/illustrations/ · D10 32-bit Lossless · D11 Raw/Cooked Integrity · D12 Fallback IDs</div>
    <h2>1. 6 Cặp Sống / Chín (Phân biệt trực quan rõ ràng)</h2>
    <div class="pair-grid">{pair_cards}</div>
    <h2>2. 3 Fallback Mới Trên 3 Nền Màu (#F7F5EE · #FCFBF7 · #214E39)</h2>
    <div class="fb-grid">{fb_cards}</div>
    <h2>3. Bộ 5 Món Nồi + Nồi Đất Fallback (58dp)</h2>
    <div class="pot-grid">{pot_cards}</div>
    <h2>4. Thang Kích Thước 32 · 44 · 48 · 52 · 58dp (gồm các ảnh màu sáng & tỉ lệ ngang)</h2>
    <div class="scale-wrap">{scale_rows}</div>
    </body></html>"""


if __name__ == "__main__":
    main()
