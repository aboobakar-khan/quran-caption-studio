// Ayah detection: silence segmentation, in-browser Whisper, live microphone listening,
// and transcript alignment. All of it runs in the tab — no server, no API keys.

import { Quran, normalizeAr } from './quran.js';

/** Decode the audio track of a media file to an AudioBuffer. */
export async function decodeAudio(file) {
  const buf = await file.arrayBuffer();
  const AC = window.AudioContext || window.webkitAudioContext;
  const ctx = new AC();
  const audio = await ctx.decodeAudioData(buf.slice(0));
  await ctx.close();
  return audio;
}

export function toMono(audioBuffer) {
  const n = audioBuffer.length;
  const out = new Float32Array(n);
  for (let c = 0; c < audioBuffer.numberOfChannels; c++) {
    const ch = audioBuffer.getChannelData(c);
    for (let i = 0; i < n; i++) out[i] += ch[i] / audioBuffer.numberOfChannels;
  }
  return out;
}

export async function resample(audioBuffer, rate = 16000) {
  const len = Math.ceil(audioBuffer.duration * rate);
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const ctx = new OAC(1, len, rate);
  const src = ctx.createBufferSource();
  src.buffer = audioBuffer;
  src.connect(ctx.destination);
  src.start();
  const rendered = await ctx.startRendering();
  return rendered.getChannelData(0);
}

/**
 * Split the recitation into utterance units at silence gaps.
 * Returns [{start, end}] in seconds.
 */
export function segmentBySilence(audioBuffer, opts = {}) {
  const { win = 0.02, minGap = 0.16, minLen = 0.32, dropDb = 26 } = opts;
  const mono = toMono(audioBuffer);
  const sr = audioBuffer.sampleRate;
  const hop = Math.floor(win * sr);
  const frames = Math.floor(mono.length / hop);
  const rms = new Float32Array(frames);
  let peak = 0;
  for (let f = 0; f < frames; f++) {
    let s = 0;
    for (let i = 0; i < hop; i++) { const v = mono[f * hop + i] || 0; s += v * v; }
    const r = Math.sqrt(s / hop);
    rms[f] = r;
    if (r > peak) peak = r;
  }
  const db = (v) => 20 * Math.log10(Math.max(v, 1e-8));
  const floor = Math.max(db(peak) - dropDb, -52);
  const voiced = new Uint8Array(frames);
  for (let f = 0; f < frames; f++) voiced[f] = db(rms[f]) > floor ? 1 : 0;

  // close tiny holes
  const holeFrames = Math.floor(0.06 / win);
  for (let f = 1; f < frames - 1; f++) {
    if (!voiced[f]) {
      let j = f;
      while (j < frames && !voiced[j]) j++;
      if (j - f <= holeFrames && f > 0 && j < frames) for (let k = f; k < j; k++) voiced[k] = 1;
      f = j;
    }
  }

  const units = [];
  let start = -1;
  const gapFrames = Math.floor(minGap / win);
  let silence = 0;
  for (let f = 0; f < frames; f++) {
    if (voiced[f]) {
      if (start < 0) start = f;
      silence = 0;
    } else if (start >= 0) {
      silence++;
      if (silence >= gapFrames) {
        const end = f - silence + 1;
        if ((end - start) * win >= minLen) units.push({ start: start * win, end: end * win });
        start = -1;
        silence = 0;
      }
    }
  }
  if (start >= 0) units.push({ start: start * win, end: Math.min(audioBuffer.duration, frames * win) });

  // merge very short fragments into the previous unit
  const merged = [];
  for (const u of units) {
    if (merged.length && u.end - u.start < minLen * 0.8) merged[merged.length - 1].end = u.end;
    else merged.push({ ...u });
  }
  return merged;
}

/** Assign ayahs to utterance units, weighting by word count. */
export function distributeAyahs(ayahs, units, duration) {
  const out = [];
  const weights = ayahs.map((a) => Math.max(2, a.ar.split(/\s+/).length));
  const total = weights.reduce((s, w) => s + w, 0);
  const bounds = [];
  let acc = 0;
  const unitEdges = units && units.length ? [...units.map((u) => u.start), units[units.length - 1].end] : null;
  const snap = (t) => {
    if (!unitEdges) return t;
    let best = unitEdges[0], bd = Infinity;
    for (const e of unitEdges) { const d = Math.abs(e - t); if (d < bd) { bd = d; best = e; } }
    return bd < Math.min(0.45, duration * 0.03) ? best : t;
  };
  for (let i = 0; i < ayahs.length; i++) {
    acc += weights[i];
    bounds.push(snap((acc / total) * duration));
  }
  let start = 0;
  for (let i = 0; i < ayahs.length; i++) {
    const end = i === ayahs.length - 1 ? duration : bounds[i];
    out.push({ ayah: ayahs[i], start, end: Math.max(start + 0.4, end) });
    start = end;
  }
  return out;
}

/**
 * Turn an ASR result into a located ayah range.
 * The transcript decides WHICH ayahs; its own timestamps (or silence gaps) decide WHEN.
 */
export function detectFromChunks(chunks) {
  const full = chunks.map((c) => c.text || '').join(' ').trim();
  if (!full) return null;
  const range = Quran.locateRange(full);
  if (!range) return null;
  const units = chunks
    .filter((c) => typeof c.start === 'number')
    .map((c) => ({ start: c.start, end: Math.max(c.start + 0.3, c.end ?? c.start + 2) }));
  return { range, transcript: full, units };
}

/** Locate a pasted transcript to a contiguous ayah range. */
export function detectFromText(text) {
  const range = Quran.locateRange(String(text || ''));
  return range ? { range, transcript: text, units: [] } : null;
}

/** Old per-chunk matcher, kept as a fallback when the transcript has no clear range. */
export function matchChunksToAyahs(chunks) {
  const results = [];
  let cursor = -1;
  for (const ch of chunks) {
    const text = (ch.text || '').trim();
    if (!text || normalizeAr(text).length < 4) continue;
    const hit = Quran.bestMatch(text, cursor);
    if (!hit || hit.score < 3.2) continue;
    const prev = results[results.length - 1];
    if (prev && prev.ayah.idx === hit.ayah.idx) { prev.end = ch.end ?? prev.end; continue; }
    if (prev && hit.ayah.idx < prev.ayah.idx) continue;
    results.push({ ayah: hit.ayah, start: ch.start, end: ch.end, score: hit.score, text });
    cursor = hit.ayah.idx;
  }
  return results;
}

/* ---------------- Whisper (transformers.js, in a worker) ---------------- */

let worker = null;
let workerModel = null;

function ensureWorker() {
  if (!worker) {
    worker = new Worker(new URL('./whisper-worker.js', import.meta.url), { type: 'module' });
  }
  return worker;
}

/** Hard stop: the worker is killed, so nothing is left chewing the CPU. */
export function stopWhisper() {
  if (worker) worker.terminate();
  worker = null;
  workerModel = null;
}

/**
 * Transcribe a clip with Whisper on a worker thread.
 * Progress is 0..1 across two stages: model download (0-0.45) and decoding (0.45-1).
 */
export async function transcribeWhisper(audioBuffer, { model, onStatus, onProgress, onBackend } = {}) {
  if (onStatus) onStatus('preparing audio (16 kHz mono)');
  const pcm = await resample(audioBuffer, 16000);
  if (workerModel && workerModel !== model) stopWhisper();
  const w = ensureWorker();
  return new Promise((resolve, reject) => {
    w.onmessage = (e) => {
      const d = e.data || {};
      if (d.type === 'status') { onStatus && onStatus(d.text); return; }
      if (d.type === 'backend') { onBackend && onBackend(d.device); onStatus && onStatus('running on ' + d.device); return; }
      if (d.type === 'download') {
        const pct = d.pct || 0;
        const size = d.totalMB ? ` (${d.loadedMB.toFixed(0)}/${d.totalMB.toFixed(0)} MB)` : '';
        onStatus && onStatus(`downloading ${d.file} ${Math.round(pct * 100)}%${size}`);
        onProgress && onProgress(pct * 0.45);
        return;
      }
      if (d.type === 'progress') { onProgress && onProgress(0.45 + (d.pct || 0) * 0.55); return; }
      if (d.type === 'result') { workerModel = model; resolve(d); return; }
      if (d.type === 'error') { reject(new Error(d.message || 'transcription failed')); }
    };
    w.onerror = (ev) => reject(new Error(ev.message || 'speech worker failed'));
    w.postMessage({ type: 'transcribe', model, pcm }, [pcm.buffer]);
  });
}
