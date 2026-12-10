// Caption style library + colour looks. Every preset is plain data the renderer understands.

const GOLD = { type: 'gradient', from: '#fbecc0', to: '#c9973f', angle: 100 };
const GOLD_SOFT = { type: 'gradient', from: '#fff7e2', to: '#e3c07c', angle: 100 };
const WHITE = { type: 'solid', color: '#ffffff' };
const CREAM = { type: 'solid', color: '#f6efe2' };
const MINT = { type: 'solid', color: '#d8f0e6' };

const F = {
  // Amiri / Amiri Quran drop the joining forms of the Uthmani text in Chrome canvas,
  // so the Quran sets are built on Scheherazade New, Noto Naskh Arabic and Lateef.
  amiriQ: "'Scheherazade New'",
  amiri: "'Noto Naskh Arabic'",
  scheh: "'Scheherazade New'",
  naskh: "'Noto Naskh Arabic'",
  lateef: "'Lateef'",
  kufi: "'Reem Kufi'",
  ruqaa: "'Aref Ruqaa'",
  nastaliq: "'Noto Nastaliq Urdu'",
  inter: "'Inter'",
  corm: "'Cormorant Garamond'",
};

const ar = (o) => Object.assign({
  lang: 'ar', cat: 'ar', font: F.amiriQ, weight: 400, size: 0.078, lh: 1.9,
  align: 'center', color: GOLD, pos: 0.5, maxW: 0.84, variant: 'uthmani',
  marker: 'ornate', anim: { in: 'rise', dur: 0.55, word: false },
  ref: { show: true, color: 'rgba(217,178,106,.85)' },
  translation: null,
  bg: { type: 'none' },
}, o);

export const PRESETS = [
  // ---------- ARABIC (classical / premium) ----------
  ar({ id: 'madinah-gold', name: 'Madinah Gold', font: F.amiriQ, size: 0.079, color: GOLD,
       stroke: { w: 0.0008, color: 'rgba(70,45,0,.35)' }, shadow: { blur: 0.014, color: 'rgba(0,0,0,.5)', y: 0.004 },
       bg: { type: 'scrim', color: 'rgba(4,10,10,.55)' }, pos: 0.5, marker: 'ornate', anim: { in: 'rise', dur: 0.6 } }),

  ar({ id: 'mushaf-page', name: 'Mushaf Page', font: F.amiriQ, size: 0.072, color: { type: 'solid', color: '#20180c' },
       bg: { type: 'card', color: 'rgba(248,240,224,.96)', radius: 0.012, padX: 0.05, padY: 0.035, border: 'rgba(160,120,50,.55)' },
       ref: { show: true, color: 'rgba(120,85,30,.85)' }, pos: 0.5, marker: 'ornate', anim: { in: 'fade', dur: 0.4 } }),

  ar({ id: 'night-glass', name: 'Night Glass', font: F.scheh, size: 0.082, color: WHITE, lh: 1.85,
       shadow: { blur: 0.02, color: 'rgba(0,0,0,.65)', y: 0.005 },
       bg: { type: 'glass', color: 'rgba(12,18,22,.42)', radius: 0.016, padX: 0.05, padY: 0.035, border: 'rgba(255,255,255,.14)' },
       pos: 0.52, marker: 'circle', anim: { in: 'blur', dur: 0.6 } }),

  ar({ id: 'emerald-frame', name: 'Emerald Frame', font: F.amiri, weight: 700, size: 0.075, color: { type: 'solid', color: '#eafff6' },
       bg: { type: 'frame', color: 'rgba(4,26,22,.35)', border: 'rgba(120,220,190,.5)', radius: 0.006, padX: 0.055, padY: 0.04 },
       pos: 0.5, marker: 'dots', anim: { in: 'fade', dur: 0.5 } }),

  ar({ id: 'kufi-poster', name: 'Kufi Poster', font: F.kufi, weight: 700, size: 0.072, color: WHITE, lh: 1.7,
       variant: 'simple', align: 'center', bg: { type: 'none' }, marker: 'none',
       shadow: { blur: 0.018, color: 'rgba(0,0,0,.6)', y: 0.004 }, pos: 0.5, anim: { in: 'scale', dur: 0.45 } }),

  ar({ id: 'kufi-panel', name: 'Kufi Panel', font: F.kufi, weight: 600, size: 0.06, color: { type: 'solid', color: '#0d1a14' },
       variant: 'simple', bg: { type: 'card', color: 'rgba(219,240,224,.95)', radius: 0.004, padX: 0.045, padY: 0.03 },
       ref: { show: true, color: 'rgba(20,60,45,.7)' }, marker: 'plain', pos: 0.5, anim: { in: 'rise', dur: 0.5 } }),

  ar({ id: 'ruqaa-royal', name: 'Ruqaa Royal', font: F.ruqaa, weight: 700, size: 0.08, color: GOLD_SOFT,
       variant: 'simple', lh: 2.0, stroke: { w: 0.0012, color: 'rgba(40,25,0,.5)' },
       shadow: { blur: 0.02, color: 'rgba(0,0,0,.55)', y: 0.005 },
       bg: { type: 'glow', color: 'rgba(120,85,20,.35)' }, pos: 0.5, marker: 'ornate', anim: { in: 'rise', dur: 0.6 } }),

  ar({ id: 'naskh-clean', name: 'Naskh Clean', font: F.naskh, weight: 500, size: 0.062, color: WHITE, lh: 2.0,
       shadow: { blur: 0.012, color: 'rgba(0,0,0,.7)', y: 0.003 },
       bg: { type: 'scrim', color: 'rgba(0,0,0,.42)' }, pos: 0.5, marker: 'circle', anim: { in: 'fade', dur: 0.4 } }),

  ar({ id: 'lateef-quiet', name: 'Lateef Quiet', font: F.lateef, weight: 400, size: 0.07, color: CREAM, lh: 2.05,
       bg: { type: 'none' }, shadow: { blur: 0.016, color: 'rgba(0,0,0,.55)', y: 0.004 },
       pos: 0.46, marker: 'none', anim: { in: 'fade', dur: 0.7 } }),

  ar({ id: 'gold-bar', name: 'Gold Ribbon', font: F.amiriQ, size: 0.072, color: { type: 'solid', color: '#20180c' },
       bg: { type: 'ribbon', color: 'rgba(233,199,124,.94)', padY: 0.028 },
       marker: 'plain', ref: { show: true, color: 'rgba(30,20,0,.75)' }, pos: 0.5, anim: { in: 'rise', dur: 0.45 } }),

  ar({ id: 'ink-card', name: 'Ink Card', font: F.scheh, weight: 400, size: 0.068, color: { type: 'solid', color: '#f2ede3' },
       bg: { type: 'card', color: 'rgba(16,20,24,.88)', radius: 0.02, padX: 0.05, padY: 0.035, border: 'rgba(255,255,255,.1)' },
       pos: 0.5, marker: 'circle', anim: { in: 'rise', dur: 0.5 } }),

  ar({ id: 'teal-wash', name: 'Teal Wash', font: F.amiri, weight: 400, size: 0.076, color: MINT,
       shadow: { blur: 0.024, color: 'rgba(0,40,30,.6)', y: 0.006 },
       bg: { type: 'glow', color: 'rgba(20,120,100,.32)' }, pos: 0.5, marker: 'ornate', anim: { in: 'blur', dur: 0.55 } }),

  ar({ id: 'word-focus', name: 'Word Focus', font: F.amiriQ, size: 0.08, color: GOLD_SOFT, lh: 1.9,
       bg: { type: 'scrim', color: 'rgba(3,8,8,.5)' }, marker: 'dots', pos: 0.5,
       anim: { in: 'fade', dur: 0.3, word: true } }),

  ar({ id: 'cinema-lower', name: 'Cinema Lower', font: F.scheh, size: 0.058, color: WHITE, lh: 1.9,
       pos: 0.79, maxW: 0.88, align: 'center',
       shadow: { blur: 0.02, color: 'rgba(0,0,0,.85)', y: 0.004 },
       bg: { type: 'scrim', color: 'rgba(0,0,0,.55)' }, marker: 'plain', anim: { in: 'rise', dur: 0.4 } }),

  ar({ id: 'huge-statement', name: 'Huge Statement', font: F.amiri, weight: 700, size: 0.105, color: WHITE, lh: 1.7,
       maxW: 0.9, shadow: { blur: 0.03, color: 'rgba(0,0,0,.6)', y: 0.008 },
       bg: { type: 'none' }, marker: 'none', pos: 0.5, anim: { in: 'scale', dur: 0.5 } }),

  ar({ id: 'soft-shadow', name: 'Soft Shadow', font: F.naskh, weight: 400, size: 0.07, color: CREAM,
       shadow: { blur: 0.035, color: 'rgba(0,0,0,.75)', y: 0.008 }, bg: { type: 'none' },
       pos: 0.5, marker: 'ornate', anim: { in: 'fade', dur: 0.6 } }),

  ar({ id: 'arch-panel', name: 'Arch Panel', font: F.amiriQ, size: 0.066, color: { type: 'solid', color: '#1b1408' },
       bg: { type: 'card', color: 'rgba(250,246,236,.97)', radius: 0.09, padX: 0.05, padY: 0.05, border: 'rgba(190,150,80,.6)' },
       ref: { show: true, color: 'rgba(120,85,30,.8)' }, marker: 'ornate', pos: 0.5, anim: { in: 'rise', dur: 0.5 } }),

  ar({ id: 'mono-caption', name: 'Mono Caption', font: F.kufi, weight: 500, size: 0.052, color: WHITE,
       variant: 'simple', lh: 1.8, bg: { type: 'card', color: 'rgba(0,0,0,.72)', radius: 0.004, padX: 0.04, padY: 0.024 },
       ref: { show: false }, marker: 'plain', pos: 0.82, anim: { in: 'fade', dur: 0.3 } }),

  ar({ id: 'sunrise', name: 'Sunrise', font: F.amiri, weight: 700, size: 0.077, color: { type: 'gradient', from: '#ffe8b8', to: '#ff9a5a', angle: 90 },
       stroke: { w: 0.001, color: 'rgba(80,30,0,.35)' }, bg: { type: 'glow', color: 'rgba(255,140,60,.22)' },
       pos: 0.5, marker: 'ornate', anim: { in: 'rise', dur: 0.55 } }),

  ar({ id: 'pearl', name: 'Pearl', font: F.scheh, size: 0.074, color: { type: 'gradient', from: '#ffffff', to: '#b9cbd6', angle: 90 },
       bg: { type: 'glass', color: 'rgba(255,255,255,.1)', radius: 0.014, padX: 0.045, padY: 0.03, border: 'rgba(255,255,255,.22)' },
       pos: 0.5, marker: 'circle', anim: { in: 'blur', dur: 0.55 } }),

  ar({ id: 'deep-space', name: 'Deep Space', font: F.amiriQ, size: 0.075, color: { type: 'gradient', from: '#dbe9ff', to: '#7f9dd1', angle: 90 },
       bg: { type: 'scrim', color: 'rgba(6,10,26,.6)' }, pos: 0.5, marker: 'dots', anim: { in: 'fade', dur: 0.65 } }),

  ar({ id: 'tajweed-lines', name: 'Study Lines', font: F.naskh, weight: 500, size: 0.056, color: WHITE, lh: 2.1,
       bg: { type: 'card', color: 'rgba(8,14,18,.9)', radius: 0.008, padX: 0.045, padY: 0.032, border: 'rgba(63,168,143,.35)' },
       ref: { show: true, color: 'rgba(63,168,143,.95)' }, marker: 'plain', pos: 0.5, anim: { in: 'fade', dur: 0.35 } }),

  ar({ id: 'nastaliq-urdu-look', name: 'Nastaliq Mood', font: F.nastaliq, weight: 400, size: 0.058, color: CREAM, lh: 2.3,
       variant: 'simple', bg: { type: 'card', color: 'rgba(14,18,22,.85)', radius: 0.014, padX: 0.045, padY: 0.03 },
       pos: 0.5, marker: 'none', anim: { in: 'fade', dur: 0.5 } }),

  ar({ id: 'neon-edge', name: 'Neon Edge', font: F.kufi, weight: 700, size: 0.07, color: { type: 'solid', color: '#e8fff8' },
       variant: 'simple', stroke: { w: 0.0016, color: 'rgba(63,168,143,.9)' },
       shadow: { blur: 0.03, color: 'rgba(63,200,170,.65)', y: 0 }, bg: { type: 'none' },
       pos: 0.5, marker: 'none', anim: { in: 'scale', dur: 0.45 } }),

  ar({ id: 'paper-strip', name: 'Paper Strip', font: F.amiriQ, size: 0.062, color: { type: 'solid', color: '#241c10' },
       bg: { type: 'ribbon', color: 'rgba(247,241,228,.96)', padY: 0.03 }, pos: 0.72, maxW: 0.9,
       marker: 'ornate', ref: { show: false }, anim: { in: 'rise', dur: 0.4 } }),

  ar({ id: 'royal-purple', name: 'Royal Dusk', font: F.amiri, weight: 400, size: 0.074, color: { type: 'gradient', from: '#f3e6ff', to: '#b79ae0', angle: 90 },
       bg: { type: 'glow', color: 'rgba(90,50,140,.35)' }, pos: 0.5, marker: 'ornate', anim: { in: 'blur', dur: 0.6 } }),

  // ---------- BILINGUAL ----------
  ar({ id: 'bi-gold-en', name: 'Gold + English', cat: 'bi', font: F.amiriQ, size: 0.072, color: GOLD, pos: 0.52,
       bg: { type: 'scrim', color: 'rgba(4,10,10,.58)' },
       translation: { lang: 'en', font: F.corm, weight: 400, size: 0.026, color: 'rgba(255,255,255,.92)', lh: 1.5, gap: 0.022, italic: false, maxW: 0.8 } }),

  ar({ id: 'bi-clean-en', name: 'Clean + English', cat: 'bi', font: F.naskh, weight: 500, size: 0.062, color: WHITE,
       shadow: { blur: 0.014, color: 'rgba(0,0,0,.7)', y: 0.003 }, bg: { type: 'card', color: 'rgba(10,14,18,.78)', radius: 0.014, padX: 0.045, padY: 0.032 },
       translation: { lang: 'en', font: F.inter, weight: 400, size: 0.023, color: 'rgba(230,238,244,.9)', lh: 1.55, gap: 0.02, maxW: 0.78 } }),

  ar({ id: 'bi-glass-ur', name: 'Glass + Urdu', cat: 'bi', font: F.amiriQ, size: 0.07, color: WHITE,
       bg: { type: 'glass', color: 'rgba(10,16,20,.4)', radius: 0.016, padX: 0.045, padY: 0.034, border: 'rgba(255,255,255,.14)' },
       translation: { lang: 'ur', font: F.nastaliq, weight: 400, size: 0.028, color: 'rgba(235,245,240,.95)', lh: 2.0, gap: 0.016, maxW: 0.78 } }),

  ar({ id: 'bi-cream-ur', name: 'Cream + Urdu', cat: 'bi', font: F.amiriQ, size: 0.066, color: { type: 'solid', color: '#231a0d' },
       bg: { type: 'card', color: 'rgba(249,243,231,.97)', radius: 0.012, padX: 0.045, padY: 0.034, border: 'rgba(170,130,60,.5)' },
       ref: { show: true, color: 'rgba(120,85,30,.8)' },
       translation: { lang: 'ur', font: F.nastaliq, weight: 400, size: 0.026, color: 'rgba(70,52,26,.95)', lh: 2.0, gap: 0.014, maxW: 0.76 } }),

  ar({ id: 'bi-lower-en', name: 'Lower Third + EN', cat: 'bi', font: F.scheh, size: 0.056, color: WHITE, pos: 0.78,
       maxW: 0.9, shadow: { blur: 0.02, color: 'rgba(0,0,0,.85)', y: 0.004 },
       bg: { type: 'scrim', color: 'rgba(0,0,0,.6)' }, marker: 'plain',
       translation: { lang: 'en', font: F.inter, weight: 400, size: 0.021, color: 'rgba(255,255,255,.85)', lh: 1.5, gap: 0.014, maxW: 0.86 } }),

  ar({ id: 'bi-duo', name: 'Duo Gold + Urdu', cat: 'bi', font: F.amiriQ, size: 0.068, color: GOLD,
       bg: { type: 'frame', color: 'rgba(6,12,10,.45)', border: 'rgba(217,178,106,.45)', radius: 0.008, padX: 0.05, padY: 0.038 },
       translation: { lang: 'ur', font: F.nastaliq, weight: 400, size: 0.025, color: 'rgba(240,230,205,.92)', lh: 2.0, gap: 0.016, maxW: 0.76 } }),

  ar({ id: 'bi-mushaf', name: 'Mushaf + Urdu', cat: 'bi', font: F.amiriQ, size: 0.06, color: { type: 'solid', color: '#1e1608' },
       bg: { type: 'card', color: 'rgba(250,245,234,.97)', radius: 0.01, padX: 0.045, padY: 0.032, border: 'rgba(180,140,70,.55)' },
       ref: { show: true, color: 'rgba(120,85,30,.85)' },
       translation: { lang: 'ur', font: F.nastaliq, weight: 400, size: 0.024, color: 'rgba(80,60,30,.95)', lh: 1.95, gap: 0.012, maxW: 0.74 } }),

  // ---------- ENGLISH ----------
  { id: 'en-editorial', name: 'Editorial', cat: 'en', lang: 'en', font: F.corm, weight: 400, size: 0.042, lh: 1.35,
    align: 'center', color: { type: 'solid', color: '#fbf7ef' }, pos: 0.5, maxW: 0.78, variant: 'uthmani',
    anim: { in: 'fade', dur: 0.5, word: false }, bg: { type: 'none' },
    shadow: { blur: 0.02, color: 'rgba(0,0,0,.6)', y: 0.004 }, ref: { show: true, color: 'rgba(217,178,106,.8)' }, marker: 'none' },
  { id: 'en-bold', name: 'Bold Reel', cat: 'en', lang: 'en', font: F.inter, weight: 800, size: 0.046, lh: 1.2,
    align: 'center', color: WHITE, pos: 0.5, maxW: 0.82, variant: 'uthmani',
    anim: { in: 'scale', dur: 0.4, word: true }, bg: { type: 'none' },
    shadow: { blur: 0.018, color: 'rgba(0,0,0,.65)', y: 0.004 }, ref: { show: true, color: 'rgba(217,178,106,.85)' }, marker: 'none' },
  { id: 'en-card', name: 'Quote Card', cat: 'en', lang: 'en', font: F.corm, weight: 600, size: 0.04, lh: 1.4,
    align: 'center', color: { type: 'solid', color: '#1c1710' }, pos: 0.5, maxW: 0.78, variant: 'uthmani',
    anim: { in: 'rise', dur: 0.5 }, bg: { type: 'card', color: 'rgba(250,246,236,.97)', radius: 0.014, padX: 0.05, padY: 0.04, border: 'rgba(180,140,70,.5)' },
    ref: { show: true, color: 'rgba(120,85,30,.8)' }, marker: 'none' },
  { id: 'en-lower', name: 'Lower Third', cat: 'en', lang: 'en', font: F.inter, weight: 500, size: 0.03, lh: 1.4,
    align: 'center', color: WHITE, pos: 0.8, maxW: 0.88, variant: 'uthmani',
    anim: { in: 'rise', dur: 0.35 }, bg: { type: 'scrim', color: 'rgba(0,0,0,.62)' },
    shadow: { blur: 0.012, color: 'rgba(0,0,0,.8)', y: 0.002 }, ref: { show: false }, marker: 'none' },
  { id: 'en-serif-gold', name: 'Serif Gold', cat: 'en', lang: 'en', font: F.corm, weight: 600, size: 0.042, lh: 1.35,
    align: 'center', color: GOLD_SOFT, pos: 0.5, maxW: 0.78, variant: 'uthmani',
    anim: { in: 'fade', dur: 0.6 }, bg: { type: 'glow', color: 'rgba(120,85,20,.3)' },
    shadow: { blur: 0.016, color: 'rgba(0,0,0,.5)', y: 0.004 }, ref: { show: true, color: 'rgba(217,178,106,.85)' }, marker: 'none' },
  { id: 'en-caption-bar', name: 'Caption Bar', cat: 'en', lang: 'en', font: F.inter, weight: 600, size: 0.028, lh: 1.35,
    align: 'center', color: { type: 'solid', color: '#0d1317' }, pos: 0.84, maxW: 0.9, variant: 'uthmani',
    anim: { in: 'fade', dur: 0.25 }, bg: { type: 'ribbon', color: 'rgba(233,199,124,.95)', padY: 0.02 },
    ref: { show: false }, marker: 'none' },

  // ---------- URDU ----------
  { id: 'ur-nastaliq-gold', name: 'Nastaliq Gold', cat: 'ur', lang: 'ur', font: F.nastaliq, weight: 400, size: 0.04, lh: 2.1,
    align: 'center', color: GOLD_SOFT, pos: 0.5, maxW: 0.8, variant: 'uthmani',
    anim: { in: 'fade', dur: 0.55 }, bg: { type: 'scrim', color: 'rgba(4,10,10,.55)' },
    shadow: { blur: 0.018, color: 'rgba(0,0,0,.55)', y: 0.004 }, ref: { show: true, color: 'rgba(217,178,106,.8)' }, marker: 'none' },
  { id: 'ur-card', name: 'Urdu Card', cat: 'ur', lang: 'ur', font: F.nastaliq, weight: 400, size: 0.036, lh: 2.1,
    align: 'center', color: { type: 'solid', color: '#1d1710' }, pos: 0.5, maxW: 0.78, variant: 'uthmani',
    anim: { in: 'rise', dur: 0.5 }, bg: { type: 'card', color: 'rgba(250,246,236,.97)', radius: 0.014, padX: 0.05, padY: 0.04, border: 'rgba(180,140,70,.5)' },
    ref: { show: true, color: 'rgba(120,85,30,.8)' }, marker: 'none' },
  { id: 'ur-glass', name: 'Urdu Glass', cat: 'ur', lang: 'ur', font: F.nastaliq, weight: 400, size: 0.038, lh: 2.1,
    align: 'center', color: WHITE, pos: 0.52, maxW: 0.8, variant: 'uthmani',
    anim: { in: 'blur', dur: 0.55 }, bg: { type: 'glass', color: 'rgba(10,16,20,.42)', radius: 0.016, padX: 0.048, padY: 0.038, border: 'rgba(255,255,255,.14)' },
    ref: { show: true, color: 'rgba(217,178,106,.85)' }, marker: 'none' },
  { id: 'ur-naskh', name: 'Urdu Naskh', cat: 'ur', lang: 'ur', font: F.naskh, weight: 500, size: 0.034, lh: 2.0,
    align: 'center', color: CREAM, pos: 0.8, maxW: 0.88, variant: 'uthmani',
    anim: { in: 'fade', dur: 0.4 }, bg: { type: 'scrim', color: 'rgba(0,0,0,.6)' },
    shadow: { blur: 0.014, color: 'rgba(0,0,0,.7)', y: 0.003 }, ref: { show: false }, marker: 'none' },
];

export const LOOKS = [
  { id: 'none', name: 'Original', css: 'none', vignette: 0, grain: 0 },
  { id: 'cinema', name: 'Cinema', css: 'contrast(1.12) saturate(0.94) brightness(0.97)', vignette: 0.42, grain: 0.05 },
  { id: 'warm', name: 'Golden Hour', css: 'contrast(1.06) saturate(1.18) brightness(1.04) sepia(0.12)', vignette: 0.25, grain: 0.03 },
  { id: 'teal', name: 'Teal Orange', css: 'contrast(1.15) saturate(1.25) hue-rotate(-6deg)', vignette: 0.3, grain: 0.04 },
  { id: 'soft', name: 'Soft Light', css: 'contrast(0.96) saturate(1.04) brightness(1.08)', vignette: 0.15, grain: 0.02 },
  { id: 'mono', name: 'Monochrome', css: 'grayscale(1) contrast(1.16) brightness(0.98)', vignette: 0.35, grain: 0.06 },
  { id: 'film', name: 'Film 400', css: 'contrast(1.1) saturate(0.88) brightness(1.02) sepia(0.08)', vignette: 0.4, grain: 0.12 },
  { id: 'vivid', name: 'Vivid', css: 'contrast(1.2) saturate(1.4)', vignette: 0.2, grain: 0.02 },
  { id: 'moody', name: 'Moody', css: 'contrast(1.2) saturate(0.8) brightness(0.9)', vignette: 0.55, grain: 0.07 },
  { id: 'fade', name: 'Faded', css: 'contrast(0.9) saturate(0.85) brightness(1.06)', vignette: 0.2, grain: 0.05 },
  { id: 'cool', name: 'Cool Blue', css: 'contrast(1.08) saturate(1.1) hue-rotate(8deg) brightness(1.02)', vignette: 0.3, grain: 0.03 },
  { id: 'night', name: 'Night', css: 'contrast(1.25) saturate(1.05) brightness(0.78)', vignette: 0.5, grain: 0.09 },
];

export const FONTS = {
  ar: ["'Scheherazade New'", "'Noto Naskh Arabic'", "'Lateef'", "'Reem Kufi'", "'Aref Ruqaa'", "'Noto Nastaliq Urdu'"],
  en: [F.inter, F.corm],
  ur: [F.nastaliq, F.naskh, F.amiri],
};

/** Fonts without the full set of Quranic marks — these get the plain Imlaei edition. */
export const LIMITED_MARK_FONTS = new Set([F.kufi, F.ruqaa]);

export const ANIMS = ['rise', 'fade', 'blur', 'scale', 'none'];
export const MARKERS = ['ornate', 'circle', 'dots', 'plain', 'none'];
