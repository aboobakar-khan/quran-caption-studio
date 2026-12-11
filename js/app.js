// App controller: file loading, timeline, style library UI, detection wiring, export.

import { Quran } from './quran.js';
import { PRESETS, LOOKS, FONTS, ANIMS, MARKERS, LIMITED_MARK_FONTS } from './styles.js';
import { Renderer } from './render.js';
import {
  decodeAudio, segmentBySilence, distributeAyahs, detectFromChunks, stopWhisper,
  detectFromText, transcribeWhisper,
} from './detect.js';
import { exportMP4, exportWebM, downloadBlob } from './export.js';

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => [...document.querySelectorAll(sel)];

const state = {
  file: null,
  videoUrl: null,
  duration: 0,
  audioBuffer: null,
  aspect: '9:16',
  outW: 1080,
  outH: 1920,
  segments: [],
  selectedId: null,
  preset: structuredClone(PRESETS[0]),
  look: LOOKS[1],
  edition: 'uthmani',
  guide: false,
  playing: false,
  detecting: false,
  stopFlag: false,
  styleCat: 'ar',
  exportMode: 'realtime',
  sampleAyah: null,
};

const videoEl = document.createElement('video');
videoEl.playsInline = true;
videoEl.preload = 'auto';
videoEl.crossOrigin = 'anonymous';

let renderer = null;
let rafId = 0;
let dragging = null;

/* ------------------------------------------------------------------ utils */

function toast(msg, ms = 2200) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('on');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove('on'), ms);
}

function fmt(t) {
  if (!isFinite(t)) t = 0;
  const m = Math.floor(t / 60);
  const s = t % 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

function log(el, msg, cls = '') {
  const div = document.createElement('div');
  if (cls) div.className = cls;
  div.textContent = msg;
  el.appendChild(div);
  el.scrollTop = el.scrollHeight;
}

const uid = () => Math.random().toString(36).slice(2, 9);

// `base` is the SHORT side, so 9:16 at 1080 gives a true 1080x1920 reel.
function sizeFor(aspect, base) {
  const [a, b] = aspect.split(':').map(Number);
  if (a >= b) return { w: Math.round((base * a) / b), h: base };
  return { w: base, h: Math.round((base * b) / a) };
}

/* ------------------------------------------------------------------ canvas */

function setupCanvas() {
  const { w, h } = sizeFor(state.aspect, state.outW);
  state.outW = w; state.outH = h;
  const canvas = $('#preview');
  renderer = new Renderer(canvas);
  renderer.resize(w, h);
  canvas.style.aspectRatio = `${w} / ${h}`;
  canvas.style.maxHeight = '100%';
  $('#stageBadge').textContent = `${w} × ${h} · ${state.aspect}`;
}

function resolvePreset(seg) {
  if (seg && seg.presetId) {
    const p = PRESETS.find((x) => x.id === seg.presetId);
    if (p) return p;
  }
  return state.preset;
}

function segAt(t) {
  for (const s of state.segments) if (t >= s.start && t < s.end) return s;
  return null;
}

function renderAt(t) {
  if (!renderer) return;
  const seg = segAt(t);
  let ayah = null, preset = state.preset, label = null, simple = null;
  if (seg) {
    ayah = Quran.get(seg.s, seg.v);
    preset = resolvePreset(seg);
    const surah = Quran.surah(seg.s);
    label = `${surah ? surah.en : 'Surah'} ${seg.s}:${seg.v}`;
    if (Quran.simple && (state.edition === 'simple' || LIMITED_MARK_FONTS.has(preset.font))) {
      simple = Quran.plain(ayah);
    }
  }
  renderer.render({
    video: state.file ? videoEl : null,
    time: t,
    seg, ayah, preset,
    look: state.look,
    surahLabel: label,
    simpleText: simple,
    guide: state.guide,
  });
}

function loop() {
  if (state.detecting) { rafId = requestAnimationFrame(loop); return; }
  renderAt(videoEl.currentTime || 0);
  updatePlayhead();
  $('#timeLabel').textContent = `${fmt(videoEl.currentTime || 0)} / ${fmt(state.duration)}`;
  rafId = requestAnimationFrame(loop);
}

/* ------------------------------------------------------------------ file */

async function loadVideoFile(file) {
  if (!file) return;
  state.file = file;
  if (state.videoUrl) URL.revokeObjectURL(state.videoUrl);
  state.videoUrl = URL.createObjectURL(file);
  videoEl.src = state.videoUrl;
  $('#fileName').textContent = `${file.name} · ${(file.size / 1048576).toFixed(1)} MB`;
  $('#emptyHint').classList.add('hidden');
  await new Promise((res) => {
    videoEl.onloadedmetadata = res;
    videoEl.onerror = res;
  });
  state.duration = videoEl.duration || 0;
  $('#scrub').max = 1000;
  renderTimeline();
  toast('Video loaded — now detect or place ayahs');
  // decode audio in the background for detection + export
  try {
    state.audioBuffer = await decodeAudio(file);
    log($('#detectLog'), `audio decoded · ${state.audioBuffer.duration.toFixed(1)}s`);
  } catch (e) {
    log($('#detectLog'), 'audio decode failed: ' + e.message, 'bad');
  }
  videoEl.currentTime = 0;
}

/* ------------------------------------------------------------------ segments */

function addSegment(s, v, start, end, opts = {}) {
  const seg = { id: uid(), s, v, start: Math.max(0, start), end: Math.min(state.duration || end, Math.max(start + 0.4, end)), ...opts };
  state.segments.push(seg);
  state.segments.sort((a, b) => a.start - b.start);
  state.selectedId = seg.id;
  renderTimeline();
  updateSegEditor();
  return seg;
}

function replaceSegments(list) {
  state.segments = list.map((s) => ({ id: uid(), ...s }));
  state.segments.sort((a, b) => a.start - b.start);
  state.selectedId = state.segments[0]?.id || null;
  renderTimeline();
  updateSegEditor();
}

function selectedSeg() {
  return state.segments.find((s) => s.id === state.selectedId) || null;
}

/* ------------------------------------------------------------------ timeline */

function renderTimeline() {
  const track = $('#tlTrack');
  const ruler = $('#tlRuler');
  track.innerHTML = '';
  ruler.innerHTML = '';
  const dur = state.duration || 1;
  const w = $('#timeline').clientWidth || 800;
  const pxPerSec = w / dur;

  const step = dur > 120 ? 30 : dur > 60 ? 15 : dur > 30 ? 5 : 2;
  for (let t = 0; t <= dur; t += step) {
    const x = t * pxPerSec;
    const span = document.createElement('span');
    span.style.left = `${x}px`;
    span.textContent = `${Math.round(t)}s`;
    ruler.appendChild(span);
    const i = document.createElement('i');
    i.style.left = `${x}px`;
    ruler.appendChild(i);
  }

  for (const seg of state.segments) {
    const el = document.createElement('div');
    el.className = 'seg' + (seg.id === state.selectedId ? ' sel' : '');
    el.dataset.id = seg.id;
    el.style.left = `${seg.start * pxPerSec}px`;
    el.style.width = `${Math.max(8, (seg.end - seg.start) * pxPerSec)}px`;
    const ayah = Quran.get(seg.s, seg.v);
    el.innerHTML = `<div class="k">${seg.s}:${seg.v}</div><div class="a">${ayah ? ayah.ar.slice(0, 40) : ''}</div>
      <div class="h l" data-h="l"></div><div class="h r" data-h="r"></div>`;
    track.appendChild(el);
  }
  $('#segCount').textContent = `${state.segments.length} segment${state.segments.length === 1 ? '' : 's'}`;
}

function updatePlayhead() {
  const dur = state.duration || 1;
  const w = $('#timeline').clientWidth || 800;
  const t = videoEl.currentTime || 0;
  $('#tlPlayhead').style.left = `${(t / dur) * w}px`;
  if (!dragging) $('#scrub').value = String(Math.round((t / dur) * 1000));
}

function timelineSeek(clientX) {
  const rect = $('#timeline').getBoundingClientRect();
  const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
  videoEl.currentTime = ratio * (state.duration || 0);
  renderAt(videoEl.currentTime);
}

function initTimelineDrag() {
  const timeline = $('#timeline');
  const track = $('#tlTrack');

  track.addEventListener('pointerdown', (e) => {
    const segEl = e.target.closest('.seg');
    if (!segEl) { timelineSeek(e.clientX); return; }
    const seg = state.segments.find((s) => s.id === segEl.dataset.id);
    if (!seg) return;
    state.selectedId = seg.id;
    updateSegEditor();
    renderTimeline();
    const handle = e.target.dataset.h;
    const rect = track.getBoundingClientRect();
    const pxPerSec = rect.width / (state.duration || 1);
    dragging = { seg, mode: handle || 'move', startX: e.clientX, origStart: seg.start, origEnd: seg.end, pxPerSec };
    e.preventDefault();
    e.stopPropagation();
  });

  window.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dt = (e.clientX - dragging.startX) / dragging.pxPerSec;
    const { seg, mode, origStart, origEnd } = dragging;
    if (mode === 'move') {
      const len = origEnd - origStart;
      let s = Math.max(0, Math.min(state.duration - len, origStart + dt));
      seg.start = s; seg.end = s + len;
    } else if (mode === 'l') {
      seg.start = Math.max(0, Math.min(seg.end - 0.3, origStart + dt));
    } else {
      seg.end = Math.min(state.duration, Math.max(seg.start + 0.3, origEnd + dt));
    }
    renderTimeline();
    updateSegEditor();
    renderAt(seg.start + 0.05);
  });

  window.addEventListener('pointerup', () => { dragging = null; });

  timeline.addEventListener('dblclick', (e) => {
    if (!e.target.closest('.seg')) return;
    const segEl = e.target.closest('.seg');
    const seg = state.segments.find((s) => s.id === segEl.dataset.id);
    if (seg) { videoEl.currentTime = seg.start; selectTab('ayah'); }
  });
}

/* ------------------------------------------------------------------ panels */

function selectTab(name) {
  $$('.tab').forEach((t) => t.classList.toggle('active', t.dataset.tab === name));
  $$('.panel').forEach((p) => p.classList.toggle('active', p.dataset.panel === name));
}

/* ------------------------------------------------------------------ style UI */

function buildStyleGrid() {
  const grid = $('#styleGrid');
  grid.innerHTML = '';
  const list = PRESETS.filter((p) => (p.cat || 'ar') === state.styleCat);
  $('#styleCount').textContent = `${list.length} styles in this set · ${PRESETS.length} total`;
  const thumbW = 186, thumbH = 250;
  for (const preset of list) {
    const card = document.createElement('div');
    card.className = 'style-card' + (preset.id === state.preset.id ? ' on' : '');
    card.dataset.id = preset.id;
    const canvas = document.createElement('canvas');
    canvas.width = thumbW; canvas.height = thumbH;
    card.appendChild(canvas);
    const nm = document.createElement('div');
    nm.className = 'nm';
    nm.innerHTML = `<span>${preset.name}</span><em>${preset.lang.toUpperCase()}</em>`;
    card.appendChild(nm);
    grid.appendChild(card);
    drawThumb(canvas, preset);
    card.addEventListener('click', () => {
      const seg = selectedSeg();
      if (state.applyTo === 'seg' && seg) {
        seg.presetId = preset.id;
        toast(`Style "${preset.name}" pinned to ${seg.s}:${seg.v}`);
      } else {
        state.preset = structuredClone(preset);
        toast(preset.name);
      }
      $$('.style-card').forEach((c) => c.classList.toggle('on', c.dataset.id === preset.id));
      syncTypeControls();
      renderAt(videoEl.currentTime || 0);
    });
  }
}

function drawThumb(canvas, preset) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, '#12262a');
  g.addColorStop(1, '#070b0d');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // fake video content: soft light shapes
  const rg = ctx.createRadialGradient(W * 0.7, H * 0.25, 4, W * 0.7, H * 0.25, W * 0.9);
  rg.addColorStop(0, 'rgba(90,160,140,.35)');
  rg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = rg;
  ctx.fillRect(0, 0, W, H);

  const ayah = state.sampleAyah || Quran.ayahs[0];
  const tmp = new Renderer(canvas);
  tmp.resize(W, H);
  tmp.render({
    video: null, time: 99, seg: { start: 0, end: 100, s: ayah.s, v: ayah.v },
    ayah, preset, look: { css: 'none', vignette: 0.2, grain: 0 },
    surahLabel: `${Quran.surah(ayah.s)?.en || ''} ${ayah.s}:${ayah.v}`,
    simpleText: Quran.plain(ayah),
  });
}

function buildLookGrid() {
  const grid = $('#lookGrid');
  grid.innerHTML = '';
  for (const look of LOOKS) {
    const card = document.createElement('div');
    card.className = 'look-card' + (look.id === state.look.id ? ' on' : '');
    const c = document.createElement('canvas');
    c.width = 108; c.height = 140;
    card.appendChild(c);
    const s = document.createElement('span');
    s.textContent = look.name;
    card.appendChild(s);
    grid.appendChild(card);
    drawLookThumb(c, look);
    card.addEventListener('click', () => {
      state.look = look;
      $$('.look-card').forEach((x) => x.classList.remove('on'));
      card.classList.add('on');
      renderAt(videoEl.currentTime || 0);
    });
  }
}

function drawLookThumb(c, look) {
  const ctx = c.getContext('2d');
  const W = c.width, H = c.height;
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, '#2c4a52');
  g.addColorStop(0.5, '#8a6a4a');
  g.addColorStop(1, '#12181c');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  ctx.beginPath();
  ctx.arc(W * 0.5, H * 0.38, W * 0.26, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,235,200,.85)';
  ctx.fill();
  // apply look
  const tmp = document.createElement('canvas');
  tmp.width = W; tmp.height = H;
  tmp.getContext('2d').drawImage(c, 0, 0);
  ctx.clearRect(0, 0, W, H);
  ctx.filter = look.css === 'none' ? 'none' : look.css;
  ctx.drawImage(tmp, 0, 0);
  ctx.filter = 'none';
  if (look.vignette) {
    const rg = ctx.createRadialGradient(W / 2, H / 2, W * 0.2, W / 2, H / 2, H * 0.75);
    rg.addColorStop(0, 'rgba(0,0,0,0)');
    rg.addColorStop(1, `rgba(0,0,0,${look.vignette})`);
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, W, H);
  }
}

/* ------------------------------------------------------------------ type controls */

function ctlRange(label, min, max, step, value, onInput, format = (v) => v.toFixed(2)) {
  const wrap = document.createElement('div');
  wrap.className = 'ctl';
  wrap.innerHTML = `<label>${label}</label><input type="range" min="${min}" max="${max}" step="${step}" value="${value}"><span class="val"></span>`;
  const input = wrap.querySelector('input');
  const val = wrap.querySelector('.val');
  val.textContent = format(+value);
  input.addEventListener('input', () => {
    val.textContent = format(+input.value);
    onInput(+input.value);
    renderAt(videoEl.currentTime || 0);
  });
  return wrap;
}

function ctlSelect(label, options, value, onChange) {
  const wrap = document.createElement('div');
  wrap.className = 'ctl';
  wrap.innerHTML = `<label>${label}</label><select>${options.map((o) => `<option value="${o.v}"${o.v === value ? ' selected' : ''}>${o.t}</option>`).join('')}</select>`;
  wrap.querySelector('select').addEventListener('change', (e) => { onChange(e.target.value); renderAt(videoEl.currentTime || 0); });
  return wrap;
}

function ctlColor(label, value, onChange) {
  const wrap = document.createElement('div');
  wrap.className = 'ctl';
  const hex = (value && value.type === 'solid' && /^#[0-9a-f]{6}$/i.test(value.color)) ? value.color : '#ffffff';
  wrap.innerHTML = `<label>${label}</label><input type="color" value="${hex}"><select style="flex:0 0 78px"><option value="solid">solid</option><option value="gradient">grad</option></select>`;
  const [inp, sel] = wrap.querySelectorAll('input,select');
  inp.addEventListener('input', () => { onChange({ type: sel.value, color: inp.value, from: inp.value, to: '#c9973f', angle: 100 }); renderAt(videoEl.currentTime || 0); });
  sel.addEventListener('change', () => { onChange({ type: sel.value, color: inp.value, from: inp.value, to: '#c9973f', angle: 100 }); renderAt(videoEl.currentTime || 0); });
  return wrap;
}

function ctlToggle(label, value, onChange) {
  const wrap = document.createElement('div');
  wrap.className = 'tog';
  wrap.innerHTML = `<span>${label}</span><input type="checkbox"${value ? ' checked' : ''}>`;
  wrap.querySelector('input').addEventListener('change', (e) => { onChange(e.target.checked); renderAt(videoEl.currentTime || 0); });
  return wrap;
}

function buildTypeControls() {
  const box = $('#typeControls');
  box.innerHTML = '';
  const p = state.preset;
  const langKey = p.lang === 'ur' ? 'ur' : p.lang === 'en' ? 'en' : 'ar';

  box.appendChild(ctlSelect('Font', FONTS[langKey].map((f) => ({ v: f.replace(/'/g, ''), t: f.replace(/'/g, '') })), p.font.replace(/'/g, ''), (v) => { p.font = `'${v}'`; }));
  box.appendChild(ctlRange('Size', 0.03, 0.14, 0.001, p.size, (v) => { p.size = v; }, (v) => `${Math.round(v * 1000) / 10}%`));
  box.appendChild(ctlRange('Line height', 1.2, 2.6, 0.05, p.lh ?? 1.85, (v) => { p.lh = v; }, (v) => v.toFixed(2)));
  box.appendChild(ctlRange('Weight', 300, 800, 100, p.weight ?? 400, (v) => { p.weight = v; }, (v) => String(v)));
  box.appendChild(ctlRange('Width', 0.5, 1, 0.01, p.maxW ?? 0.84, (v) => { p.maxW = v; }, (v) => `${Math.round(v * 100)}%`));
  box.appendChild(ctlRange('Vertical', 0.12, 0.9, 0.005, p.pos ?? 0.5, (v) => { p.pos = v; }, (v) => `${Math.round(v * 100)}%`));
  box.appendChild(ctlColor('Colour', p.color, (v) => { p.color = v; }));
  box.appendChild(ctlRange('Stroke', 0, 0.004, 0.0002, p.stroke?.w ?? 0, (v) => { p.stroke = { ...(p.stroke || { color: 'rgba(0,0,0,.4)' }), w: v }; }, (v) => v.toFixed(3)));
  box.appendChild(ctlRange('Shadow', 0, 0.06, 0.002, p.shadow?.blur ?? 0, (v) => { p.shadow = { ...(p.shadow || { color: 'rgba(0,0,0,.6)', y: 0.004 }), blur: v }; }, (v) => v.toFixed(3)));
  box.appendChild(ctlSelect('Marker', MARKERS.map((m) => ({ v: m, t: m })), p.marker || 'ornate', (v) => { p.marker = v; }));
  box.appendChild(ctlToggle('Show reference', p.ref?.show !== false, (v) => { p.ref = { ...(p.ref || { color: 'rgba(217,178,106,.85)' }), show: v }; }));
  box.appendChild(ctlToggle('Translation line', !!p.translation, (v) => {
    if (v) {
      p.translation = p.lang === 'en'
        ? { lang: 'en', font: "'Cormorant Garamond'", weight: 400, size: 0.026, color: 'rgba(255,255,255,.9)', lh: 1.5, gap: 0.02, maxW: 0.8 }
        : { lang: p.lang === 'ur' ? 'en' : 'en', font: "'Cormorant Garamond'", weight: 400, size: 0.026, color: 'rgba(255,255,255,.9)', lh: 1.5, gap: 0.02, maxW: 0.8 };
    } else p.translation = null;
    buildTypeControls();
  }));
  if (p.translation) {
    box.appendChild(ctlSelect('Translation', [{ v: 'en', t: 'English' }, { v: 'ur', t: 'Urdu' }], p.translation.lang, (v) => { p.translation.lang = v; }));
    box.appendChild(ctlRange('Tr. size', 0.012, 0.05, 0.001, p.translation.size, (v) => { p.translation.size = v; }, (v) => `${(v * 100).toFixed(1)}%`));
  }
}

function buildAnimControls() {
  const box = $('#animControls');
  box.innerHTML = '';
  const p = state.preset;
  p.anim = p.anim || { in: 'fade', dur: 0.5, word: false };
  box.appendChild(ctlSelect('In', ANIMS.map((a) => ({ v: a, t: a })), p.anim.in, (v) => { p.anim.in = v; }));
  box.appendChild(ctlRange('Duration', 0.1, 1.5, 0.05, p.anim.dur ?? 0.5, (v) => { p.anim.dur = v; }, (v) => `${v.toFixed(2)}s`));
  box.appendChild(ctlToggle('Word by word', !!p.anim.word, (v) => { p.anim.word = v; }));
}

function buildLookControls() {
  const box = $('#lookControls');
  box.innerHTML = '';
  box.appendChild(ctlRange('Vignette', 0, 0.8, 0.02, state.look.vignette || 0, (v) => { state.look = { ...state.look, vignette: v }; }, (v) => v.toFixed(2)));
  box.appendChild(ctlRange('Grain', 0, 0.3, 0.01, state.look.grain || 0, (v) => { state.look = { ...state.look, grain: v }; }, (v) => v.toFixed(2)));
  box.appendChild(ctlToggle('Safe-area guide', state.guide, (v) => { state.guide = v; }));
}

function syncTypeControls() { buildTypeControls(); buildAnimControls(); }

/* ------------------------------------------------------------------ ayah tab */

function buildSurahPicker() {
  const sel = $('#surahSel');
  sel.innerHTML = Quran.surahs.map((s) => `<option value="${s.n}">${s.n}. ${s.en} — ${s.tr} (${s.count} ayah)</option>`).join('');
  const chips = $('#surahChips');
  chips.innerHTML = '';
  [1, 2, 18, 36, 55, 67, 112].forEach((n) => {
    const b = document.createElement('button');
    b.className = 'chip';
    b.textContent = Quran.surah(n).en;
    b.addEventListener('click', () => { sel.value = n; runSearch(`${n}:1`); });
    chips.appendChild(b);
  });
}

function renderAyahResults(hits) {
  const box = $('#ayahResults');
  box.innerHTML = '';
  for (const h of hits) {
    const a = h.ayah;
    const el = document.createElement('div');
    el.className = 'result';
    el.innerHTML = `<div class="k">${a.s}:${a.v} · ${Quran.surah(a.s).en}</div>
      <div class="ar">${a.ar}</div>
      <div class="tr">${a.en}</div>`;
    el.addEventListener('click', () => {
      const t = videoEl.currentTime || 0;
      const seg = segAt(t);
      if (seg) { seg.s = a.s; seg.v = a.v; seg.presetId = seg.presetId; renderTimeline(); updateSegEditor(); }
      else addSegment(a.s, a.v, t, Math.min(state.duration || t + 4, t + Math.max(2.5, (state.duration || 10) / 6)));
      renderAt(t);
      toast(`Placed ${a.s}:${a.v}`);
    });
    box.appendChild(el);
  }
  if (!hits.length) box.innerHTML = '<div class="dim" style="padding:8px">No match.</div>';
}

function runSearch(q) {
  if (!Quran.ready) return;
  renderAyahResults(Quran.searchAny(q, 12));
}

/* ------------------------------------------------------------------ segment editor */

function updateSegEditor() {
  const seg = selectedSeg();
  const body = $('#segEditorBody');
  const hint = $('#segEditorHint');
  if (!seg) { body.classList.add('hidden'); hint.classList.remove('hidden'); return; }
  hint.classList.add('hidden');
  body.classList.remove('hidden');
  const ayah = Quran.get(seg.s, seg.v);
  $('#segTitle').textContent = `${seg.s}:${seg.v} — ${Quran.surah(seg.s)?.en || ''}`;
  $('#segStart').value = seg.start.toFixed(2);
  $('#segEnd').value = seg.end.toFixed(2);
}

/* ------------------------------------------------------------------ detection */

function setDetectProgress(p) {
  $('#detectBar').style.width = `${Math.round(p * 100)}%`;
}

async function runDetection() {
  if (!state.audioBuffer) { toast('Load a video first'); return; }
  const engine = document.querySelector('input[name=engine]:checked').value;
  if (engine === 'live') return runLiveListen();

  const logEl = $('#detectLog');
  state.detecting = true;
  $('#btnDetect').disabled = true;
  $('#btnDetectStop').disabled = false;
  logEl.innerHTML = '';
  const model = $('#modelSel').value;
  const wasPlaying = !videoEl.paused;
  if (wasPlaying) videoEl.pause();
  const t0 = performance.now();
  const stageEl = $('#detectStage');
  const barEl = $('#detectBar');
  let stageLabel = 'starting';
  const tick = setInterval(() => {
    const secs = ((performance.now() - t0) / 1000).toFixed(0);
    if (stageEl) stageEl.textContent = `${stageLabel} · ${secs}s`;
  }, 250);
  const setStage = (label) => { stageLabel = label; if (stageEl) stageEl.textContent = `${label} · 0s`; };
  try {
    log(logEl, `engine: whisper · ${model.split('/').pop()} · worker thread`);
    const out = await transcribeWhisper(state.audioBuffer, {
      model,
      onStatus: (s) => {
        log(logEl, s);
        if (/^downloading/.test(s)) { setStage('downloading the model'); barEl.classList.remove('indeterminate'); }
        else if (/^transcribing/.test(s)) { setStage('transcribing'); barEl.classList.add('indeterminate'); }
        else if (/^preparing/.test(s)) setStage('preparing audio');
        else if (/^loading/.test(s)) setStage('loading the model');
      },
      onProgress: (x) => {
        if (typeof x !== 'number') return;
        if (x > 0.44) barEl.classList.remove('indeterminate');
        setDetectProgress(x);
      },
      onBackend: (d) => { const el = $('#backendTag'); if (el) el.textContent = d; },
    });
    setDetectProgress(1);
    barEl.classList.remove('indeterminate');
    setStage('placing ayahs');
    const chunks = out.chunks && out.chunks.length
      ? out.chunks.map((c) => ({ start: c.start ?? 0, end: c.end ?? (c.start ?? 0) + 3, text: c.text }))
      : [{ start: 0, end: state.duration, text: out.text }];
    log(logEl, `heard ${chunks.length} phrase(s)`);
    if (out.text) log(logEl, `text: ${out.text.slice(0, 180)}${out.text.length > 180 ? '…' : ''}`);

    const det = detectFromChunks(chunks);
    if (!det) {
      log(logEl, 'transcript did not locate a clear ayah range — use Surah align or pick by hand', 'bad');
      toast('Could not place the ayahs');
    } else {
      const { range } = det;
      log(logEl, `range ${range.ayahs[0].s}:${range.ayahs[0].v} → ${range.ayahs[range.ayahs.length - 1].s}:${range.ayahs[range.ayahs.length - 1].v} · ${range.ayahs.length} ayah · confidence ${range.score.toFixed(2)}`);
      const units = det.units.length >= 2 ? det.units : (state.audioBuffer ? segmentBySilence(state.audioBuffer) : []);
      const placed = distributeAyahs(range.ayahs, units, state.duration);
      replaceSegments(placed.map((p) => ({ s: p.ayah.s, v: p.ayah.v, start: p.start, end: p.end })));
      log(logEl, `placed ${range.ayahs.length} ayah(s): ${range.ayahs.map((a) => `${a.s}:${a.v}`).join(', ')}`);
      log(logEl, `done in ${((performance.now() - t0) / 1000).toFixed(1)}s on ${out.device || 'wasm'}`);
      toast(`${range.ayahs.length} ayahs placed`);
    }
  } catch (e) {
    log(logEl, 'error: ' + e.message, 'bad');
    toast('Detection failed: ' + e.message);
  } finally {
    state.detecting = false;
    clearInterval(tick);
    if (stageEl) stageEl.textContent = '';
    barEl.classList.remove('indeterminate');
    $('#btnDetect').disabled = false;
    $('#btnDetectStop').disabled = true;
    renderAt(videoEl.currentTime || 0);
  }
}

let recognition = null;
function runLiveListen() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { toast('This browser has no speech recognition'); return; }
  if (recognition) { recognition.stop(); recognition = null; return; }
  const logEl = $('#detectLog');
  recognition = new SR();
  recognition.lang = 'ar-SA';
  recognition.continuous = true;
  recognition.interimResults = true;
  let cursor = -1;
  let lastEnd = videoEl.currentTime;
  recognition.onresult = (ev) => {
    for (let i = ev.resultIndex; i < ev.results.length; i++) {
      const res = ev.results[i];
      if (!res.isFinal) continue;
      const text = res[0].transcript;
      log(logEl, `heard: ${text}`);
      const hit = Quran.bestMatch(text, cursor);
      if (!hit || hit.score < 3.2) { log(logEl, '  no ayah match'); continue; }
      cursor = hit.ayah.idx;
      const now = videoEl.currentTime;
      const prev = state.segments[state.segments.length - 1];
      if (prev && prev.s === hit.ayah.s && prev.v === hit.ayah.v) { prev.end = now; renderTimeline(); }
      else {
        addSegment(hit.ayah.s, hit.ayah.v, Math.max(0, lastEnd - 0.3), Math.max(lastEnd + 0.8, now));
        log(logEl, `  → ${hit.ayah.s}:${hit.ayah.v} (${hit.score.toFixed(1)})`);
      }
      lastEnd = now;
    }
  };
  recognition.onerror = (e) => log(logEl, 'mic error: ' + e.error, 'bad');
  recognition.onend = () => { if (recognition) { try { recognition.start(); } catch (e) {} } };
  recognition.start();
  $('#btnDetect').disabled = true;
  $('#btnDetectStop').disabled = false;
  toast('Listening — play the video aloud or recite');
}

function stopLive() {
  if (recognition) { try { recognition.stop(); } catch (e) {} recognition = null; }
  $('#btnDetect').disabled = false;
  $('#btnDetectStop').disabled = true;
}

async function runSurahAlign() {
  if (!state.duration) { toast('Load a video first'); return; }
  const s = +$('#surahSel').value;
  const startV = Math.max(1, +$('#startAyah').value || 1);
  const surah = Quran.surah(s);
  const logEl = $('#detectLog');
  logEl.innerHTML = '';
  let units = [];
  if (state.audioBuffer) {
    log(logEl, 'finding pauses…');
    units = segmentBySilence(state.audioBuffer);
    log(logEl, `${units.length} utterance(s) detected`);
  }
  let count = +$('#ayahCount').value || 0;
  if (!count) count = units.length || Math.min(surah.count, 6);
  count = Math.min(count, surah.count - startV + 1);
  const ayahs = [];
  for (let i = 0; i < count; i++) {
    const a = Quran.get(s, startV + i);
    if (a) ayahs.push(a);
  }
  const placed = distributeAyahs(ayahs, units, state.duration);
  replaceSegments(placed.map((p) => ({ s: p.ayah.s, v: p.ayah.v, start: p.start, end: p.end })));
  log(logEl, `aligned ${ayahs.length} ayahs from ${s}:${startV}`);
  toast(`${ayahs.length} ayahs aligned`);
}

async function runTranscriptAlign() {
  const text = $('#transcriptBox').value;
  const logEl = $('#detectLog');
  logEl.innerHTML = '';
  const det = detectFromText(text);
  if (!det) { log(logEl, 'could not locate that text in the Quran', 'bad'); return; }
  const { range } = det;
  const units = state.audioBuffer ? segmentBySilence(state.audioBuffer) : [];
  const placed = distributeAyahs(range.ayahs, units, state.duration || 10);
  replaceSegments(placed.map((p) => ({ s: p.ayah.s, v: p.ayah.v, start: p.start, end: p.end })));
  log(logEl, `range ${range.ayahs[0].s}:${range.ayahs[0].v} → ${range.ayahs[range.ayahs.length - 1].s}:${range.ayahs[range.ayahs.length - 1].v} · ${range.ayahs.length} ayah`);
  toast(`${range.ayahs.length} ayahs aligned from text`);
}

/* ------------------------------------------------------------------ export */

let lastExportUrl = null;

async function doExport() {
  if (!state.file) { toast('Load a video first'); return; }
  if (!state.segments.length) { toast('Place at least one ayah first'); return; }
  const format = $('#formatSel').value;
  const q = $('#qualitySel').value;
  const fps = +$('#fpsSel').value;
  const bitrate = q === 'max' ? 28_000_000 : q === 'standard' ? 10_000_000 : 18_000_000;
  const logEl = $('#exportLog');
  logEl.innerHTML = '';
  $('#btnExport').disabled = true;
  state.stopFlag = false;
  const canvas = $('#preview');
  const drawFrame = (t) => renderAt(t);
  drawFrame.canvas = canvas;

  try {
    const started = performance.now();
    let blob;
    if (format === 'mp4') {
      log(logEl, `rendering MP4 ${state.outW}×${state.outH} @ ${fps}fps`);
      blob = await exportMP4({
        video: videoEl, duration: state.duration, width: state.outW, height: state.outH,
        fps, bitrate, audioBuffer: state.audioBuffer, drawFrame, mode: state.exportMode || 'realtime',
        onStatus: (m) => log(logEl, m),
        onProgress: (p) => { $('#exportBar').style.width = `${Math.round(p * 100)}%`; },
        shouldStop: () => state.stopFlag,
      });
    } else {
      log(logEl, 'rendering WebM (real-time capture)');
      blob = await exportWebM({
        video: videoEl, duration: state.duration, fps, bitrate, drawFrame, canvas,
        audioBuffer: state.audioBuffer,
        onProgress: (p) => { $('#exportBar').style.width = `${Math.round(p * 100)}%`; },
        shouldStop: () => state.stopFlag,
      });
    }
    const secs = ((performance.now() - started) / 1000).toFixed(1);
    const name = `ayah-${Date.now()}.${format === 'mp4' ? 'mp4' : 'webm'}`;
    lastExportUrl = downloadBlob(blob, name);
    log(logEl, `done in ${secs}s · ${(blob.size / 1048576).toFixed(1)} MB`);
    $('#exportResult').innerHTML = `<p><a href="${lastExportUrl}" download="${name}">Download ${name}</a> (${(blob.size / 1048576).toFixed(1)} MB)</p>`;
    window.__lastExport = { blob, name, url: lastExportUrl };
    toast('Export ready');
  } catch (e) {
    log(logEl, 'error: ' + e.message, 'bad');
    toast('Export failed: ' + e.message);
  } finally {
    $('#btnExport').disabled = false;
  }
}

function saveStill() {
  const canvas = $('#preview');
  canvas.toBlob((blob) => {
    downloadBlob(blob, `ayah-still-${Date.now()}.png`);
    toast('Still frame saved');
  }, 'image/png');
}

/* ------------------------------------------------------------------ project io */

function saveProject() {
  const data = {
    version: 1, aspect: state.aspect, outW: state.outW,
    preset: state.preset, look: state.look, edition: state.edition,
    segments: state.segments.map(({ id, ...s }) => s),
  };
  downloadBlob(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), 'ayah-project.json');
}

async function loadProject(file) {
  const data = JSON.parse(await file.text());
  if (data.preset) state.preset = data.preset;
  if (data.look) state.look = LOOKS.find((l) => l.id === data.look.id) || data.look;
  if (data.aspect) { state.aspect = data.aspect; $('#aspectSel').value = data.aspect; setupCanvas(); }
  if (data.edition) { state.edition = data.edition; $('#editionSel').value = data.edition; }
  if (data.segments) replaceSegments(data.segments);
  syncTypeControls();
  buildStyleGrid();
  toast('Project loaded');
}

/* ------------------------------------------------------------------ wiring */

function initEvents() {
  $('#btnOpen').addEventListener('click', () => $('#fileInput').click());
  $('#btnOpen2').addEventListener('click', () => $('#fileInput').click());
  $('#fileInput').addEventListener('change', (e) => loadVideoFile(e.target.files[0]));

  const stage = $('#stage');
  ['dragenter', 'dragover'].forEach((ev) => stage.addEventListener(ev, (e) => { e.preventDefault(); stage.style.borderColor = 'var(--gold)'; }));
  ['dragleave', 'drop'].forEach((ev) => stage.addEventListener(ev, (e) => { e.preventDefault(); stage.style.borderColor = ''; }));
  stage.addEventListener('drop', (e) => {
    const f = e.dataTransfer.files[0];
    if (f) loadVideoFile(f);
  });

  $('#btnPlay').addEventListener('click', togglePlay);
  $('#scrub').addEventListener('input', (e) => {
    videoEl.currentTime = (+e.target.value / 1000) * state.duration;
    renderAt(videoEl.currentTime);
  });
  $('#muteChk').addEventListener('change', (e) => { videoEl.muted = e.target.checked; });
  $('#aspectSel').addEventListener('change', (e) => { state.aspect = e.target.value; setupCanvas(); renderAt(videoEl.currentTime || 0); });
  $('#resSel').addEventListener('change', (e) => { state.outW = +e.target.value; setupCanvas(); renderAt(videoEl.currentTime || 0); });
  $('#editionSel').addEventListener('change', (e) => { state.edition = e.target.value; renderAt(videoEl.currentTime || 0); });

  $$('.tab').forEach((t) => t.addEventListener('click', () => selectTab(t.dataset.tab)));
  $$('#styleCats button').forEach((b) => b.addEventListener('click', () => {
    state.styleCat = b.dataset.cat;
    $$('#styleCats button').forEach((x) => x.classList.toggle('on', x === b));
    buildStyleGrid();
  }));

  $('#btnAddSeg').addEventListener('click', () => {
    const t = videoEl.currentTime || 0;
    const hit = Quran.searchAny('55:1', 1)[0];
    addSegment(55, 1, t, Math.min(state.duration || t + 4, t + 3.2));
    toast('Segment added — pick an ayah in the Ayah tab');
  });
  $('#btnDeleteSeg').addEventListener('click', () => {
    const seg = selectedSeg();
    if (!seg) return;
    state.segments = state.segments.filter((s) => s.id !== seg.id);
    state.selectedId = null;
    renderTimeline();
    updateSegEditor();
  });
  $('#btnSplit').addEventListener('click', () => {
    const seg = selectedSeg();
    if (!seg) return;
    const t = videoEl.currentTime;
    if (t <= seg.start + 0.2 || t >= seg.end - 0.2) { toast('Playhead must be inside the segment'); return; }
    const right = { ...seg, id: uid(), start: t };
    seg.end = t;
    state.segments.push(right);
    state.segments.sort((a, b) => a.start - b.start);
    renderTimeline();
  });
  $('#btnSetStart').addEventListener('click', () => { const s = selectedSeg(); if (s) { s.start = Math.min(videoEl.currentTime, s.end - 0.3); renderTimeline(); updateSegEditor(); } });
  $('#btnSetEnd').addEventListener('click', () => { const s = selectedSeg(); if (s) { s.end = Math.max(videoEl.currentTime, s.start + 0.3); renderTimeline(); updateSegEditor(); } });
  $('#btnPrevAyah').addEventListener('click', () => stepAyah(-1));
  $('#btnNextAyah').addEventListener('click', () => stepAyah(1));
  $('#btnExtendNext').addEventListener('click', () => {
    const seg = selectedSeg();
    if (!seg) return;
    const next = state.segments.find((s) => s.start > seg.start);
    seg.end = next ? next.start : state.duration;
    renderTimeline();
    updateSegEditor();
  });
  $('#segStart').addEventListener('change', (e) => { const s = selectedSeg(); if (s) { s.start = +e.target.value; renderTimeline(); } });
  $('#segEnd').addEventListener('change', (e) => { const s = selectedSeg(); if (s) { s.end = +e.target.value; renderTimeline(); } });

  $('#ayahSearch').addEventListener('input', (e) => runSearch(e.target.value));
  $('#btnDetect').addEventListener('click', runDetection);
  $('#btnDetectStop').addEventListener('click', () => {
    state.stopFlag = true;
    stopLive();
    stopWhisper();
    if (state.detecting) {
      state.detecting = false;
      $('#btnDetect').disabled = false;
      $('#btnDetectStop').disabled = true;
      log($('#detectLog'), 'stopped', 'bad');
      toast('Detection stopped');
    }
  });
  $('#btnAlignSurah').addEventListener('click', runSurahAlign);
  $('#btnAlignText').addEventListener('click', runTranscriptAlign);

  $('#btnExport').addEventListener('click', doExport);
  $('#btnExportTop').addEventListener('click', () => { selectTab('export'); doExport(); });
  $('#btnStill').addEventListener('click', saveStill);
  $('#btnSaveProject').addEventListener('click', saveProject);
  $('#btnLoadProject').addEventListener('click', () => $('#projectInput').click());
  $('#projectInput').addEventListener('change', (e) => e.target.files[0] && loadProject(e.target.files[0]));

  document.addEventListener('keydown', (e) => {
    if (/input|textarea|select/i.test(e.target.tagName)) return;
    if (e.code === 'Space') { e.preventDefault(); togglePlay(); }
    if (e.code === 'ArrowRight') { videoEl.currentTime = Math.min(state.duration, videoEl.currentTime + 1 / 30); renderAt(videoEl.currentTime); }
    if (e.code === 'ArrowLeft') { videoEl.currentTime = Math.max(0, videoEl.currentTime - 1 / 30); renderAt(videoEl.currentTime); }
    if (e.code === 'BracketLeft') $('#btnSetStart').click();
    if (e.code === 'BracketRight') $('#btnSetEnd').click();
    if (e.code === 'Delete' || e.code === 'Backspace') $('#btnDeleteSeg').click();
  });

  window.addEventListener('resize', () => renderTimeline());
}

function stepAyah(dir) {
  const seg = selectedSeg();
  if (!seg) return;
  const cur = Quran.get(seg.s, seg.v);
  const next = Quran.byIdx(cur.idx + dir);
  if (!next) return;
  seg.s = next.s; seg.v = next.v;
  renderTimeline();
  updateSegEditor();
  renderAt(videoEl.currentTime || 0);
}

function togglePlay() {
  if (!state.file) return;
  if (videoEl.paused) {
    if (state.loopSeg) {
      const seg = selectedSeg();
      if (seg) videoEl.currentTime = seg.start;
    }
    videoEl.play();
    $('#btnPlay').textContent = '❚❚';
  } else {
    videoEl.pause();
    $('#btnPlay').textContent = '▶';
  }
}

videoEl.addEventListener('timeupdate', () => {
  if (state.loopSeg && !videoEl.paused) {
    const seg = selectedSeg();
    if (seg && videoEl.currentTime >= seg.end) videoEl.currentTime = seg.start;
  }
});
videoEl.addEventListener('play', () => { $('#btnPlay').textContent = '❚❚'; });
videoEl.addEventListener('pause', () => { $('#btnPlay').textContent = '▶'; });

/* ------------------------------------------------------------------ boot */

async function boot() {
  setupCanvas();
  initEvents();
  initTimelineDrag();
  buildLookGrid();
  buildLookControls();
  $('#stageBadge').textContent = 'loading Quran text…';

  await Quran.load();
  state.sampleAyah = Quran.get(55, 3);
  buildSurahPicker();
  buildStyleGrid();
  syncTypeControls();
  $('#stageBadge').textContent = `${state.outW} × ${state.outH} · ${state.aspect}`;
  $('#ayahResults').innerHTML = '';

  // load the display edition in the background
  Quran.loadSimple().then(() => { renderAt(videoEl.currentTime || 0); });

  // wait for the webfonts we actually use before measuring text
  const families = ["'Scheherazade New'", "'Noto Naskh Arabic'", "'Lateef'", "'Reem Kufi'", "'Aref Ruqaa'", "'Noto Nastaliq Urdu'", "'Inter'", "'Cormorant Garamond'"];
  await Promise.all(families.map((f) => document.fonts.load(`400 48px ${f}`).catch(() => null)));
  await document.fonts.ready;
  renderAt(0);
  cancelAnimationFrame(rafId);
  loop();

  // debug / automation surface
  window.__studio = {
    state, Quran, PRESETS, LOOKS,
    addSegment, replaceSegments, renderAt, renderTimeline, selectTab, buildStyleGrid,
    doExport, runSurahAlign, runDetection, runTranscriptAlign, setStyle: (id) => {
      const p = PRESETS.find((x) => x.id === id);
      if (p) { state.preset = structuredClone(p); buildStyleGrid(); syncTypeControls(); renderAt(videoEl.currentTime || 0); }
    },
    loadFile: async (f) => { await loadVideoFile(f); },
    video: videoEl,
  };
}

boot();
