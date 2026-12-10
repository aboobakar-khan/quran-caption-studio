// Canvas renderer: video frame + colour look + Arabic/English/Urdu caption block.
// The same function draws the live preview and every exported frame, so what you see is what renders.

import { toArabicDigits, stripDisplayMarks } from './quran.js';
import { LIMITED_MARK_FONTS } from './styles.js';

const easeOut = (p) => 1 - Math.pow(1 - p, 3);

function makeNoise(size = 256) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const x = c.getContext('2d');
  const img = x.createImageData(size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 110 + Math.random() * 90;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  return c;
}

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function colorToCss(c) { return c; }

function paintFor(ctx, color, box) {
  if (!color) return '#ffffff';
  if (color.type === 'gradient') {
    const a = ((color.angle ?? 90) * Math.PI) / 180;
    const cx = box.x + box.w / 2, cy = box.y + box.h / 2;
    const len = (Math.abs(Math.cos(a)) * box.w + Math.abs(Math.sin(a)) * box.h) / 2;
    const dx = Math.cos(a) * len, dy = Math.sin(a) * len;
    const g = ctx.createLinearGradient(cx - dx, cy - dy, cx + dx, cy + dy);
    g.addColorStop(0, color.from);
    g.addColorStop(1, color.to);
    return g;
  }
  return colorToCss(color.color);
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.noise = makeNoise();
    this.noisePattern = this.ctx.createPattern(this.noise, 'repeat');
  }

  resize(w, h) {
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
  }

  /** Draw one frame. `preset` is already merged (global style + segment overrides). */
  render({ video, time, seg, ayah, preset, look, surahLabel, simpleText, guide }) {
    const ctx = this.ctx;
    const W = this.canvas.width, H = this.canvas.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.filter = 'none';
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);

    if (video && video.videoWidth) this._drawVideo(video, look);
    if (look && look.vignette > 0) this._vignette(look.vignette);
    if (look && look.grain > 0) this._grain(look.grain);

    if (guide) this._guides();

    if (seg && ayah && preset) {
      this._caption({ seg, ayah, preset, time, surahLabel, simpleText, video });
    }
  }

  _drawVideo(video, look) {
    const ctx = this.ctx, W = this.canvas.width, H = this.canvas.height;
    const vw = video.videoWidth, vh = video.videoHeight;
    const scale = Math.max(W / vw, H / vh);
    const dw = vw * scale, dh = vh * scale;
    const dx = (W - dw) / 2, dy = (H - dh) / 2;
    ctx.save();
    if (look && look.css && look.css !== 'none') ctx.filter = look.css;
    try { ctx.drawImage(video, dx, dy, dw, dh); } catch (e) { /* frame not ready */ }
    ctx.restore();
  }

  _vignette(strength) {
    const ctx = this.ctx, W = this.canvas.width, H = this.canvas.height;
    const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.25, W / 2, H / 2, Math.max(W, H) * 0.72);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, `rgba(0,0,0,${Math.min(0.9, strength)})`);
    ctx.save();
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  _grain(amount) {
    const ctx = this.ctx, W = this.canvas.width, H = this.canvas.height;
    ctx.save();
    ctx.globalAlpha = Math.min(0.35, amount);
    ctx.globalCompositeOperation = 'overlay';
    ctx.fillStyle = this.noisePattern;
    ctx.translate(-Math.random() * 256, -Math.random() * 256);
    ctx.fillRect(0, 0, W + 256, H + 256);
    ctx.restore();
  }

  _guides() {
    const ctx = this.ctx, W = this.canvas.width, H = this.canvas.height;
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,.18)';
    ctx.setLineDash([12, 12]);
    ctx.lineWidth = 2;
    ctx.strokeRect(W * 0.06, H * 0.08, W * 0.88, H * 0.84);
    ctx.restore();
  }

  /* ---------------- caption ---------------- */

  _caption({ seg, ayah, preset, time, surahLabel, simpleText, video }) {
    const ctx = this.ctx, W = this.canvas.width, H = this.canvas.height;

    const dur = Math.max(0.001, seg.end - seg.start);
    const local = time - seg.start;
    const anim = preset.anim || { in: 'fade', dur: 0.5 };
    const inDur = Math.min(anim.dur ?? 0.5, dur * 0.6);
    let p = inDur > 0 ? Math.min(1, Math.max(0, local / inDur)) : 1;
    const outDur = Math.min(0.3, dur * 0.35);
    const remaining = seg.end - time;
    const fadeOut = remaining < outDur ? Math.max(0, remaining / outDur) : 1;
    const alpha = easeOut(p) * fadeOut;

    // ---- text ----
    const lang = preset.lang || 'ar';
    const isLatin = lang === 'en';
    let text;
    if (isLatin) text = ayah.en;
    else if (lang === 'ur') text = ayah.ur;
    else text = preset.variant === 'simple' && simpleText ? simpleText : ayah.ar;
    if (!isLatin && lang !== 'ur' && (LIMITED_MARK_FONTS.has(preset.font) || preset.variant === 'simple')) {
      text = stripDisplayMarks(text);
    }
    const dir = isLatin ? 'ltr' : 'rtl';
    const markerOn = !isLatin && lang !== 'ur' && preset.marker && preset.marker !== 'none';
    const fullText = text;

    const lh = preset.lh ?? 1.85;
    const maxW = (preset.maxW ?? 0.84) * W;
    const fitMax = preset.fitMax ?? (preset.translation ? 1.25 : 1.55);
    const absMax = (preset.maxSize ?? 0.165) * W;
    const maxLines = preset.maxLines ?? (preset.translation ? 2 : 3);

    // Grow short ayahs up to the column width so the block fills the frame the way a
    // designed reel does, then shrink if the block would not fit vertically.
    const measure = (px, width = maxW) => {
      const f = `${preset.weight || 400} ${px}px ${preset.font}, 'Scheherazade New', 'Noto Naskh Arabic', serif`;
      ctx.save();
      ctx.font = f;
      ctx.direction = dir;
      ctx.textBaseline = 'middle';
      const l = this._wrap(ctx, fullText, width);
      ctx.restore();
      return { f, l };
    };

    let sizePx = preset.size * W;
    let m = measure(sizePx);
    let font = m.f;
    let lines = m.l;
    if (preset.autofit !== false) {
      for (let i = 0; i < 4; i++) {
        const maxLine = Math.max(...lines.map((l) => l.width));
        if (lines.length > maxLines) {
          sizePx *= 0.9;
        } else if (maxLine < maxW * 0.9) {
          const f = Math.min(fitMax, (maxW * 0.97) / maxLine);
          if (f < 1.06) break;
          sizePx *= f;
        } else break;
        m = measure(sizePx);
        font = m.f;
        lines = m.l;
      }
      // hard guarantees: never above the absolute cap, never wider than the column
      if (sizePx > absMax) {
        sizePx = absMax;
        m = measure(sizePx); font = m.f; lines = m.l;
      }
      const longestWord = Math.max(0, ...lines.flatMap((l) => l.wordWidths));
      if (longestWord > maxW) {
        sizePx *= maxW / longestWord;
        m = measure(sizePx); font = m.f; lines = m.l;
      }
    }

    // Reserve room for the ayah-number ornament at the end of the last line.
    const markerGap = sizePx * 0.16;
    let markerW = 0;
    if (markerOn) {
      markerW = this._markerWidth(preset, ayah.v, sizePx);
      const widest = Math.max(...lines.map((l) => l.width));
      if (widest + markerGap + markerW > maxW) {
        const l2 = measure(sizePx, Math.max(maxW * 0.5, maxW - markerW - markerGap)).l;
        lines = l2;
      }
    }
    // translation block
    const tr = preset.translation;
    const trText = tr ? (tr.lang === 'ur' ? ayah.ur : ayah.en) : null;
    const trSize = tr ? tr.size * W : 0;
    const trFont = tr ? `${tr.weight || 400} ${tr.italic ? 'italic ' : ''}${trSize}px ${tr.font}, 'Inter', sans-serif` : '';
    const trLineH = tr ? trSize * (tr.lh ?? 1.5) : 0;
    const measureTr = () => {
      if (!(tr && trText)) return [];
      ctx.save();
      ctx.font = trFont;
      ctx.direction = tr.lang === 'ur' ? 'rtl' : 'ltr';
      ctx.textBaseline = 'middle';
      const l = this._wrap(ctx, trText, (tr.maxW ?? 0.8) * W);
      ctx.restore();
      return l;
    };
    let trLines = measureTr();

    // ref line
    const refShow = preset.ref && preset.ref.show && surahLabel;

    let lineH, refSize, refH, arH, trH, totalH;
    const computeHeights = () => {
      lineH = sizePx * lh;
      refSize = sizePx * 0.26;
      refH = refShow ? refSize * 3.1 : 0;
      arH = lines.length * lineH;
      trH = trLines.length ? (trLines.length * trLineH + (tr.gap ?? 0.02) * H) : 0;
      totalH = refH + arH + trH;
    };
    computeHeights();
    let guard = 0;
    while (totalH > H * 0.74 && guard++ < 4) {
      sizePx *= Math.max(0.55, (H * 0.74) / totalH);
      m = measure(sizePx);
      font = m.f;
      lines = m.l;
      computeHeights();
    }
    const blockCY = (preset.pos ?? 0.5) * H;
    const top = blockCY - totalH / 2;

    const maxLineW = Math.max(...lines.map((l) => l.width), 1);
    const boxW = Math.min(W, Math.max(maxLineW, trLines.length ? Math.max(...trLines.map((l) => l.width)) : 0) + 2 * (preset.bg?.padX ?? 0.04) * W);
    const boxH = totalH + 2 * (preset.bg?.padY ?? 0.03) * H;

    // ---- background ----
    if (preset.bg && preset.bg.type !== 'none') {
      this._bg(preset.bg, { cx: W / 2, cy: blockCY, w: boxW, h: boxH, W, H, video, alpha });
    }

    ctx.save();
    ctx.globalAlpha = alpha;

    // animation transform
    let ty = 0, scale = 1, blurPx = 0;
    if (anim.in === 'rise') ty = (1 - easeOut(p)) * H * 0.035;
    if (anim.in === 'scale') scale = 0.94 + 0.06 * easeOut(p);
    if (anim.in === 'blur') blurPx = (1 - easeOut(p)) * 14;

    if (scale !== 1 || ty !== 0 || blurPx > 0) {
      ctx.translate(W / 2, blockCY + ty);
      ctx.scale(scale, scale);
      ctx.translate(-W / 2, -blockCY);
      if (blurPx > 0.2) ctx.filter = `blur(${blurPx}px)`;
    }

    // ---- ref line ----
    let y = top;
    if (refShow) {
      ctx.save();
      ctx.font = `500 ${refSize}px 'Inter', sans-serif`;
      ctx.direction = 'ltr';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if ('letterSpacing' in ctx) ctx.letterSpacing = `${refSize * 0.22}px`;
      ctx.fillStyle = preset.ref.color || 'rgba(217,178,106,.85)';
      ctx.fillText(surahLabel.toUpperCase(), W / 2, y + refSize);
      ctx.restore();
      y += refH;
    }

    // ---- Arabic lines ----
    const wordMode = anim.word === true;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const lineCY = y + i * lineH + lineH / 2;
      ctx.save();
      ctx.font = font;
      ctx.direction = dir;
      ctx.textBaseline = 'middle';
      ctx.textAlign = preset.align === 'right' && !isLatin ? 'right' : 'center';
      const x = preset.align === 'right' ? (W + maxW) / 2 : W / 2;

      if (wordMode) {
        const n = line.words.length;
        const words = isLatin ? line.words.slice() : line.words.slice().reverse(); // visual order, left to right
        let wx = W / 2 - line.width / 2;
        ctx.textAlign = 'left';
        for (let k = 0; k < words.length; k++) {
          const idxLogical = isLatin ? k : n - 1 - k;
          const wp = Math.min(1, Math.max(0, (p * (n + 0.6) - idxLogical) / 0.6));
          const wWidth = line.wordWidths[idxLogical];
          if (wp > 0) {
            ctx.globalAlpha = alpha * easeOut(wp);
            this._textPaint(ctx, preset, line.words[idxLogical], wx, lineCY, { x: wx, y: lineCY - sizePx / 2, w: wWidth, h: sizePx });
          }
          wx += wWidth + line.spaceW;
        }
      } else {
        this._textPaint(ctx, preset, line.text, x, lineCY, { x: W / 2 - line.width / 2, y: lineCY - sizePx / 2, w: line.width, h: sizePx });
      }
      ctx.restore();
    }

    if (markerOn && lines.length && markerW) {
      const last = lines[lines.length - 1];
      const lastCY = y + (lines.length - 1) * lineH + lineH / 2;
      const textLeft = W / 2 - last.width / 2;
      const cx = Math.max(markerW / 2 + W * 0.02, textLeft - markerGap - markerW / 2);
      this._marker(preset, ayah.v, cx, lastCY, sizePx, markerW, alpha);
    }
    y += arH;

    // ---- translation ----
    if (trLines.length) {
      y += (tr.gap ?? 0.02) * H;
      for (let i = 0; i < trLines.length; i++) {
        const line = trLines[i];
        const cy = y + i * trLineH + trLineH / 2;
        ctx.save();
        ctx.font = trFont;
        ctx.direction = tr.lang === 'ur' ? 'rtl' : 'ltr';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = tr.color || 'rgba(255,255,255,.9)';
        if (tr.italic) ctx.font = trFont;
        ctx.fillText(line.text, W / 2, cy);
        ctx.restore();
      }
    }

    ctx.restore();
  }

  _markerFont(preset, sizePx) {
    const f = preset.marker === 'circle' ? 0.3 : preset.marker === 'dots' ? 0.3 : 0.4;
    return `400 ${Math.round(sizePx * f)}px 'Scheherazade New', 'Noto Naskh Arabic', serif`;
  }

  _markerString(preset, v) {
    const n = toArabicDigits(v);
    if (preset.marker === 'ornate') return `\uFD3F${n}\uFD3E`;
    if (preset.marker === 'dots') return `\u00B7 ${n} \u00B7`;
    return n;
  }

  _markerWidth(preset, v, sizePx) {
    const ctx = this.ctx;
    ctx.save();
    ctx.font = this._markerFont(preset, sizePx);
    ctx.direction = 'rtl';
    let w;
    if (preset.marker === 'circle') w = sizePx * 0.46;
    else w = ctx.measureText(this._markerString(preset, v)).width;
    ctx.restore();
    return w;
  }

  /** Ayah number ornament drawn at the end of the last line, at a controlled size. */
  _marker(preset, v, cx, cy, sizePx, markerW, alpha) {
    const ctx = this.ctx;
    const n = toArabicDigits(v);
    const col = (preset.color && preset.color.type === 'solid') ? preset.color.color
      : (preset.color && preset.color.from) || '#e8d6a8';
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = col;
    ctx.strokeStyle = col;
    ctx.font = this._markerFont(preset, sizePx);
    ctx.direction = 'rtl';
    if (preset.marker === 'circle') {
      const r = markerW * 0.5;
      ctx.lineWidth = Math.max(1.5, r * 0.08);
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillText(n, cx, cy + sizePx * 0.01);
    } else {
      ctx.fillText(this._markerString(preset, v), cx, cy);
    }
    ctx.restore();
  }

  _textPaint(ctx, preset, str, x, cy, box) {
    if (preset.stroke && preset.stroke.w > 0) {
      ctx.lineWidth = preset.stroke.w * this.canvas.width;
      ctx.strokeStyle = preset.stroke.color || 'rgba(0,0,0,.4)';
      ctx.lineJoin = 'round';
      ctx.strokeText(str, x, cy);
    }
    ctx.fillStyle = paintFor(ctx, preset.color, box);
    if (preset.shadow) {
      ctx.shadowColor = preset.shadow.color;
      ctx.shadowBlur = preset.shadow.blur * this.canvas.width;
      ctx.shadowOffsetY = (preset.shadow.y || 0) * this.canvas.height;
    }
    ctx.fillText(str, x, cy);
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
  }

  _bg(bg, { cx, cy, w, h, W, H, video, alpha }) {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = alpha;
    const padX = (bg.padX ?? 0.045) * W;
    const padY = (bg.padY ?? 0.032) * H;
    const x = cx - w / 2, y = cy - h / 2;

    if (bg.type === 'scrim') {
      const g = ctx.createLinearGradient(0, cy - h * 0.95, 0, cy + h * 0.95);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(0.5, bg.color || 'rgba(0,0,0,.5)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, cy - h * 0.95, W, h * 1.9);
    } else if (bg.type === 'ribbon') {
      const g = ctx.createLinearGradient(0, y - padY, 0, y + h + padY);
      const c = bg.color || 'rgba(233,199,124,.94)';
      g.addColorStop(0, c);
      g.addColorStop(0.5, c);
      g.addColorStop(1, c);
      ctx.fillStyle = g;
      ctx.fillRect(0, y - padY, W, h + padY * 2);
    } else if (bg.type === 'card' || bg.type === 'frame') {
      roundRect(ctx, x - padX, y - padY, w + padX * 2, h + padY * 2, (bg.radius ?? 0.012) * W);
      if (bg.type === 'card') { ctx.fillStyle = bg.color; ctx.fill(); }
      else { ctx.fillStyle = bg.color || 'rgba(0,0,0,.25)'; ctx.fill(); }
      if (bg.border) {
        ctx.lineWidth = Math.max(1.5, W * 0.0016);
        ctx.strokeStyle = bg.border;
        ctx.stroke();
      }
    } else if (bg.type === 'glass') {
      const rx = x - padX, ry = y - padY, rw = w + padX * 2, rh = h + padY * 2;
      const r = (bg.radius ?? 0.016) * W;
      ctx.save();
      roundRect(ctx, rx, ry, rw, rh, r);
      ctx.clip();
      if (video && video.videoWidth) {
        ctx.filter = 'blur(28px) saturate(1.1) brightness(0.85)';
        ctx.drawImage(video, -W * 0.05, -H * 0.05, W * 1.1, H * 1.1);
        ctx.filter = 'none';
      }
      ctx.fillStyle = bg.color || 'rgba(10,16,20,.4)';
      ctx.fillRect(rx, ry, rw, rh);
      ctx.restore();
      if (bg.border) {
        roundRect(ctx, rx, ry, rw, rh, r);
        ctx.lineWidth = Math.max(1.5, W * 0.0014);
        ctx.strokeStyle = bg.border;
        ctx.stroke();
      }
    } else if (bg.type === 'glow') {
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(w, h) * 0.85);
      g.addColorStop(0, bg.color || 'rgba(217,178,106,.28)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }
    ctx.restore();
  }

  _wrap(ctx, text, maxWidth) {
    const words = String(text).replace(/\s+/g, ' ').trim().split(' ');
    const lines = [];
    let cur = [];
    const spaceW = ctx.measureText(' ').width;
    for (const w of words) {
      const test = [...cur, w];
      const width = ctx.measureText(test.join(' ')).width;
      if (width > maxWidth && cur.length) {
        lines.push({ words: cur, text: cur.join(' '), width: ctx.measureText(cur.join(' ')).width, wordWidths: cur.map((x) => ctx.measureText(x).width), spaceW });
        cur = [w];
      } else {
        cur = test;
      }
    }
    if (cur.length) {
      lines.push({ words: cur, text: cur.join(' '), width: ctx.measureText(cur.join(' ')).width, wordWidths: cur.map((x) => ctx.measureText(x).width), spaceW });
    }
    return lines;
  }
}
