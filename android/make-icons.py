#!/usr/bin/env python3
"""Generate Android launcher icons from desktop/app/assets/icon-source.png (pure stdlib)."""
from pathlib import Path
import struct
import zlib

ROOT = Path(__file__).resolve().parent
REPO = ROOT.parent
SOURCE = REPO / 'desktop' / 'app' / 'assets' / 'icon-source.png'
RES = ROOT / 'app' / 'src' / 'main' / 'res'

DENSITIES = {'mdpi': 1.0, 'hdpi': 1.5, 'xhdpi': 2.0, 'xxhdpi': 3.0, 'xxxhdpi': 4.0}
LEGACY_DP = 48
FOREGROUND_DP = 108
SAFE_DP = 66


def read_png_rgb(path):
    data = path.read_bytes()
    assert data[:8] == b'\x89PNG\r\n\x1a\n', 'not a PNG'
    pos, idat = 8, bytearray()
    width = height = None
    while pos < len(data):
        length, kind = struct.unpack('>I4s', data[pos:pos + 8])
        chunk = data[pos + 8:pos + 8 + length]
        pos += 12 + length
        if kind == b'IHDR':
            width, height, depth, color, comp, filt, interlace = struct.unpack('>IIBBBBB', chunk)
            assert (depth, color, comp, filt, interlace) == (8, 2, 0, 0, 0), 'expect 8-bit RGB non-interlaced'
        elif kind == b'IDAT':
            idat += chunk
        elif kind == b'IEND':
            break
    raw = zlib.decompress(bytes(idat))
    stride = width * 3
    rows, prev = [], bytearray(stride)
    for y in range(height):
        start = y * (stride + 1)
        ft = raw[start]
        line = bytearray(raw[start + 1:start + 1 + stride])
        if ft == 1:
            for i in range(3, stride):
                line[i] = (line[i] + line[i - 3]) & 255
        elif ft == 2:
            for i in range(stride):
                line[i] = (line[i] + prev[i]) & 255
        elif ft == 3:
            for i in range(stride):
                left = line[i - 3] if i >= 3 else 0
                line[i] = (line[i] + ((left + prev[i]) >> 1)) & 255
        elif ft == 4:
            for i in range(stride):
                a = line[i - 3] if i >= 3 else 0
                b = prev[i]
                c = prev[i - 3] if i >= 3 else 0
                p = a + b - c
                pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
                pr = a if (pa <= pb and pa <= pc) else (b if pb <= pc else c)
                line[i] = (line[i] + pr) & 255
        elif ft != 0:
            raise ValueError('bad filter %d' % ft)
        rows.append(line)
        prev = line
    return width, height, rows


def write_png(path, width, height, rows, alpha=False):
    """rows: list of bytes/bytearray with 3 (RGB) or 4 (RGBA) bytes per pixel."""
    def chunk(kind, payload):
        return struct.pack('>I', len(payload)) + kind + payload + struct.pack('>I', zlib.crc32(kind + payload) & 0xffffffff)
    stride = width * (4 if alpha else 3)
    raw = b''.join(b'\x00' + bytes(row) for row in rows)
    header = struct.pack('>IIBBBBB', width, height, 8, 6 if alpha else 2, 0, 0, 0)
    path.write_bytes(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', header) + chunk(b'IDAT', zlib.compress(raw, 9)) + chunk(b'IEND', b''))


def crop(rows, x0, y0, x1, y1):
    return [row[x0 * 3:x1 * 3] for row in rows[y0:y1]]


def resample(src, sw, sh, dw, dh):
    """Area-average (box) downscale / bilinear upscale, returns RGB rows."""
    out = []
    sx, sy = sw / dw, sh / dh
    for y in range(dh):
        fy0, fy1 = y * sy, (y + 1) * sy
        y0, y1 = int(fy0), min(sh, int(fy1 + 0.999999))
        for_x = []
        for x in range(dw):
            fx0, fx1 = x * sx, (x + 1) * sx
            x0, x1 = int(fx0), min(sw, int(fx1 + 0.999999))
            for_x.append((x0, x1, fx0, fx1))
        line = bytearray()
        for x0, x1, fx0, fx1 in for_x:
            r = g = b = area = 0.0
            for yy in range(y0, y1):
                wy = min(fy1, yy + 1) - max(fy0, yy)
                row = src[yy]
                for xx in range(x0, x1):
                    wx = min(fx1, xx + 1) - max(fx0, xx)
                    w = wx * wy
                    o = xx * 3
                    r += row[o] * w
                    g += row[o + 1] * w
                    b += row[o + 2] * w
                    area += w
            if area == 0:
                o = min(x0, sw - 1) * 3
                row = src[min(y0, sh - 1)]
                r, g, b, area = row[o], row[o + 1], row[o + 2], 1
            line += bytes((round(r / area), round(g / area), round(b / area)))
        out.append(line)
    return out


def main():
    width, height, rows = read_png_rgb(SOURCE)
    # Background colour: average of the four 8x8 corners.
    corner = []
    for cx, cy in [(0, 0), (width - 8, 0), (0, height - 8), (width - 8, height - 8)]:
        for row in rows[cy:cy + 8]:
            for x in range(cx, cx + 8):
                corner.append(row[x * 3:x * 3 + 3])
    bg = tuple(round(sum(p[i] for p in corner) / len(corner)) for i in range(3))
    print('background colour: #%02X%02X%02X' % bg)

    for name, scale in DENSITIES.items():
        directory = RES / ('mipmap-' + name)
        directory.mkdir(parents=True, exist_ok=True)
        legacy = round(LEGACY_DP * scale)
        write_png(directory / 'ic_launcher.png', legacy, legacy,
                  resample(rows, width, height, legacy, legacy))
        canvas = round(FOREGROUND_DP * scale)
        inner = round(SAFE_DP * scale)
        art = resample(rows, width, height, inner, inner)
        pad = (canvas - inner) // 2
        blank = bytes([0, 0, 0, 0]) * canvas
        fg = [bytearray(blank) for _ in range(canvas)]
        for y in range(inner):
            row = fg[pad + y]
            src = art[y]
            for x in range(inner):
                o = (pad + x) * 4
                s = x * 3
                row[o:o + 3] = src[s:s + 3]
                row[o + 3] = 255
        write_png(directory / 'ic_launcher_foreground.png', canvas, canvas, fg, alpha=True)
        print('wrote', name, legacy, canvas)


if __name__ == '__main__':
    main()
