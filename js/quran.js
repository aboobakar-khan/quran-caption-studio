// Quran text, normalization, search index. Everything loads from local JSON — no network calls.

const DIACRITICS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u06DF-\u06E8\u08D3-\u08FF]/g;
const TATWEEL = /\u0640/g;
const NON_AR = /[^\u0621-\u064A\s]/g;

/** Strip harakat, Quranic marks and orthographic variants so ASR text and Quran text can be compared. */
export function normalizeAr(str) {
  if (!str) return '';
  return str
    .replace(DIACRITICS, '')
    .replace(TATWEEL, '')
    .replace(/[\u0622\u0623\u0625\u0671]/g, '\u0627') // alef forms -> alef
    .replace(/\u0649/g, '\u064A')                      // alef maqsura -> ya
    .replace(/\u0629/g, '\u0647')                      // ta marbuta -> ha
    .replace(/\u0624/g, '\u0648')                      // waw with hamza -> waw
    .replace(/\u0626/g, '\u064A')                      // ya with hamza -> ya
    .replace(/\u0621/g, '')                            // stand-alone hamza
    .replace(NON_AR, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const AR_DIGITS = ['\u0660','\u0661','\u0662','\u0663','\u0664','\u0665','\u0666','\u0667','\u0668','\u0669'];
export function toArabicDigits(n) {
  return String(n).split('').map((c) => (/\d/.test(c) ? AR_DIGITS[+c] : c)).join('');
}

/** Quranic pause / sajda marks that display-only fonts (Kufi, Ruqaa) do not have glyphs for. */
export function stripDisplayMarks(str) {
  return str.replace(/[\u06D6-\u06DC\u06DE\u06E9\u06DF-\u06E8]/g, '').replace(/\s+/g, ' ').trim();
}

function bigrams(s) {
  const out = new Map();
  for (let i = 0; i < s.length - 1; i++) {
    const g = s.slice(i, i + 2);
    out.set(g, (out.get(g) || 0) + 1);
  }
  return out;
}
function diceMap(A, B) {
  let hit = 0, total = 0;
  for (const [g, n] of A) { total += n; if (B.has(g)) hit += Math.min(n, B.get(g)); }
  for (const [, n] of B) total += n;
  return total ? (2 * hit) / total : 0;
}
function dice(a, b) {
  if (!a.length || !b.length) return 0;
  return diceMap(bigrams(a), bigrams(b));
}

export const Quran = {
  ready: false,
  surahs: [],
  ayahs: [],        // [{s,v,ar,en,ur,idx,nar,tok}]
  byKey: new Map(),
  simple: null,     // Map "s:v" -> plain Imlaei text (loaded on demand)
  _index: new Map(), // token -> Int32Array of ayah idx
  _idf: new Map(),

  async load(onProgress) {
    const res = await fetch('data/quran.json');
    if (!res.ok) throw new Error('quran.json missing');
    const data = await res.json();
    this.surahs = data.surahs;
    this.translations = data.translations;
    this.ayahs = data.ayahs.map(([s, v, ar, en, ur], idx) => {
      const nar = normalizeAr(ar);
      const a = { s, v, ar, en, ur, idx, nar, tok: nar.split(' ') };
      this.byKey.set(`${s}:${v}`, a);
      return a;
    });
    data.ayahs.length = 0;
    this._buildIndex();
    this.ready = true;
    if (onProgress) onProgress(1);
  },

  async loadSimple() {
    if (this.simple) return this.simple;
    const res = await fetch('data/quran-simple.json');
    const data = await res.json();
    this.simple = new Map(data.ayahs.map(([s, v, t]) => [`${s}:${v}`, t]));
    return this.simple;
  },

  _buildIndex() {
    const idx = new Map();
    for (const a of this.ayahs) {
      const seen = new Set();
      for (const t of a.tok) {
        if (t.length < 2 || seen.has(t)) continue;
        seen.add(t);
        let arr = idx.get(t);
        if (!arr) idx.set(t, (arr = []));
        arr.push(a.idx);
      }
    }
    this._index = idx;
    const N = this.ayahs.length;
    for (const [t, arr] of idx) this._idf.set(t, Math.log(1 + N / arr.length));
  },

  get(s, v) { return this.byKey.get(`${s}:${v}`) || null; },
  byIdx(i) { return this.ayahs[i] || null; },

  surah(n) { return this.surahs[n - 1]; },

  /** Plain Imlaei text for fonts without Quranic marks (sync after loadSimple()). */
  plain(ayah) {
    if (!this.simple) return ayah.ar;
    return this.simple.get(`${ayah.s}:${ayah.v}`) || ayah.ar;
  },

  /** Rank ayahs against free text (Arabic). Returns [{ayah, score}]. */
  searchAr(query, limit = 8, fromIdx = -1) {
    const q = normalizeAr(query);
    if (!q) return [];
    const tokens = [...new Set(q.split(' ').filter((t) => t.length > 1))];
    const scores = new Map();
    for (const t of tokens) {
      const arr = this._index.get(t);
      if (!arr) continue;
      const w = this._idf.get(t) || 1;
      for (const i of arr) scores.set(i, (scores.get(i) || 0) + w);
    }
    // rare-token fallback: allow partial token prefix matches when nothing hit
    if (!scores.size) {
      for (const t of tokens) {
        if (t.length < 3) continue;
        for (const [it, arr] of this._index) {
          if (it.startsWith(t.slice(0, 3)) || t.startsWith(it.slice(0, 3))) {
            for (const i of arr) scores.set(i, (scores.get(i) || 0) + 0.4);
          }
        }
      }
    }
    const out = [];
    for (const [i, base] of scores) {
      const a = this.ayahs[i];
      const sim = dice(q, a.nar);
      let score = base + sim * 6;
      if (fromIdx >= 0) {
        const d = Math.abs(i - fromIdx);
        score += d < 30 ? 1.2 : d < 120 ? 0.4 : 0;
      }
      out.push({ ayah: a, score });
    }
    out.sort((x, y) => y.score - x.score);
    return out.slice(0, limit);
  },

  /**
   * Find the contiguous run of ayahs that best explains a whole transcript.
   * Order and full context beat per-chunk guessing, which is what makes a rough
   * speech-recognition transcript usable.
   */
  locateRange(text, { maxSpan = 14 } = {}) {
    const q = normalizeAr(text);
    if (q.length < 6) return null;
    const qTok = [...new Set(q.split(' ').filter((t) => t.length > 1))];
    const qSet = new Set(qTok);
    const qBig = bigrams(q);
    let qBigTotal = 0;
    for (const [, n] of qBig) qBigTotal += n;
    const weight = (t) => this._idf.get(t) || 1;
    const total = qTok.reduce((s, t) => s + weight(t), 0);
    let best = { score: -1, start: 0, span: 1 };

    for (let start = 0; start < this.ayahs.length; start++) {
      const seen = new Set();
      const big = new Map();
      let bigTotal = 0;
      let hit = 0;
      for (let span = 1; span <= maxSpan && start + span <= this.ayahs.length; span++) {
        const a = this.ayahs[start + span - 1];
        for (const t of a.tok) {
          if (t.length < 2 || seen.has(t)) continue;
          seen.add(t);
          if (qSet.has(t)) hit += weight(t);
        }
        const s2 = ' ' + a.nar;
        for (let i = 0; i < s2.length - 1; i++) {
          const g = s2.slice(i, i + 2);
          big.set(g, (big.get(g) || 0) + 1);
          bigTotal++;
        }
        const recall = total ? hit / total : 0;
        if (recall < 0.34) continue;
        let inter = 0;
        for (const [g, n] of qBig) {
          const m = big.get(g);
          if (m) inter += Math.min(n, m);
        }
        const sim = qBigTotal + bigTotal ? (2 * inter) / (qBigTotal + bigTotal) : 0;
        const score = recall * 2.2 + sim * 3.4 - span * 0.012;
        if (score > best.score) best = { score, start, span, recall, sim };
      }
    }
    if (best.score < 1.1) return null;
    return {
      startIdx: best.start,
      endIdx: best.start + best.span - 1,
      ayahs: this.ayahs.slice(best.start, best.start + best.span),
      score: best.score,
      recall: best.recall,
      sim: best.sim,
    };
  },

  /** Best single ayah for a transcript chunk, searching forward from `fromIdx` when given. */
  bestMatch(text, fromIdx = -1) {
    const hits = this.searchAr(text, 24, fromIdx);
    if (!hits.length) return null;
    if (fromIdx < 0) return hits[0];
    const windowed = hits.filter((h) => h.ayah.idx >= fromIdx && h.ayah.idx <= fromIdx + 240);
    return (windowed[0] || hits[0]);
  },

  /** Free-text search across Arabic, English and Urdu (for the Ayah tab). */
  searchAny(query, limit = 12) {
    const raw = (query || '').trim();
    if (!raw) return [];
    const key = raw.match(/^(\d{1,3})\s*[:\-\s]\s*(\d{1,3})$/);
    if (key) {
      const a = this.get(+key[1], +key[2]);
      return a ? [{ ayah: a, score: 99 }] : [];
    }
    const ar = normalizeAr(raw);
    const isAr = /[\u0600-\u06FF]/.test(raw);
    const q = raw.toLowerCase();
    const out = [];
    for (const a of this.ayahs) {
      let score = 0;
      if (isAr) {
        if (ar && a.nar.includes(ar)) score += 8 + ar.length / 12;
        else if (ar) score += dice(ar, a.nar) * 4;
      } else {
        const en = a.en.toLowerCase();
        const ur = a.ur.toLowerCase();
        if (en.includes(q)) score += 8;
        else if (ur.includes(q)) score += 8;
        else {
          const words = q.split(/\s+/).filter((w) => w.length > 2);
          if (words.length) {
            const hit = words.filter((w) => en.includes(w) || ur.includes(w)).length;
            score += (hit / words.length) * 6;
          }
        }
      }
      if (score > 0.6) out.push({ ayah: a, score });
    }
    out.sort((x, y) => y.score - x.score);
    return out.slice(0, limit);
  },
};
