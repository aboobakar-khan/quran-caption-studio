# Quran Caption Studio

**Live:** https://aboobakar-khan.github.io/quran-caption-studio/

Runs entirely in the browser (Chrome/Edge recommended: WebCodecs gives true 1080x1920 MP4;
Safari/Firefox fall back to WebM via MediaRecorder). No server, no API keys, no uploads leave the machine.

# Ayah Studio

A caption studio for Quran recitation reels. Upload a recitation video, let the browser
work out which ayah is being recited, and lay that ayah over the video in a chosen Arabic
typography. Export a finished reel.

Everything runs in the browser tab: no backend, no build step, no API keys. The Quran text,
the fonts and the style library are static files.

## Run it

```bash
cd quran-studio
python3 serve.py          # http://127.0.0.1:8765
```

`serve.py` sends COOP/COEP headers so the in-browser speech model can use threads.
Any static server works (`npx serve`, Vercel, Netlify, GitHub Pages); the headers only
make detection faster.

Open in Chrome or Edge (WebCodecs + Web Speech need Chromium).

## What it does

1. **Upload** a recitation video (drag onto the stage). The audio track is decoded in the
   tab for detection and export.
2. **Detect the ayah** in one of four ways:
   - **Whisper, in-browser** — a quantised Whisper model transcribes the audio in the tab
     and the transcript is aligned to a contiguous ayah range. `base` is the default,
     `tiny` is faster, `small` is the most accurate. The model downloads once (~75–480 MB)
     and is then cached by the browser.
   - **Live listen** — Chrome's speech recognition on the microphone, matching each phrase
     to an ayah as it is recited or played aloud.
   - **Align by surah** — pick the surah; pauses in the recitation are detected and the
     ayahs are laid over them in order. No model, instant, and the most reliable route when
     you already know the surah.
   - **Paste a transcript** — the text is located in the Quran and spread over the video.
3. **Correct anything by hand** — click a segment, step to the previous/next ayah, drag the
   segment edges, or set start/end at the playhead. Search by Arabic, English, Urdu or
   `55:3`, and click a result to place it.
4. **Style it** — 43 caption presets: 26 Arabic, 7 bilingual, 6 English, 4 Urdu. Each is a
   full typographic setup (font, size, weight, line height, gradient or solid ink, stroke,
   shadow, background card/glass/frame/ribbon/scrim/glow, ayah-number ornament, entry
   animation). Type tab edits the live preset: font, size, weight, width, vertical position,
   colour, stroke, shadow, marker, reference line, translation line (English or Urdu).
   Arabic auto-fits the column, so a two-word ayah reads as a hero line and a long ayah
   wraps without shrinking to nothing.
5. **Look** — 12 colour grades (cinema, teal-orange, film, mono, night…), vignette and grain.
6. **Export** — MP4 (H.264 + AAC) through WebCodecs and mp4-muxer, or WebM as a fallback.
   1080 or 720, 30/60 fps, 10–28 Mbps. Also a PNG still, and project save/load as JSON.

## Fonts

Bundled locally as woff2 subsets: Amiri Quran, Scheherazade New, Noto Naskh Arabic, Lateef,
Amiri, Reem Kufi, Aref Ruqaa, Noto Nastaliq Urdu, Inter, Cormorant Garamond.
Kufi and Ruqaa have no Quranic pause marks, so those presets switch to the plain Imlaei
edition automatically; the Text tab also lets you choose the edition by hand.

## Layout

```
index.html            UI shell
css/app.css
js/app.js             controller: timeline, panels, detection wiring, export
js/render.js          canvas renderer (preview and export share it)
js/styles.js          the preset + look library
js/quran.js           Quran text, normalisation, search, ayah-range locator
js/detect.js          silence segmentation, Whisper, live listening, transcript alignment
js/export.js          WebCodecs MP4 + MediaRecorder WebM
data/quran.json       Uthmani text + Clear Quran (EN) + Jalandhry (UR), 6236 ayahs
data/quran-simple.json  plain Imlaei edition, loaded on demand
fonts/                bundled woff2 + fonts.css
vendor/mp4-muxer.mjs
samples/              a rendered example + screenshots
```

## Known limits

- Speech recognition is good on clean recitation and slips on heavy tajweed, echo or music.
  That is why every segment can be corrected by hand, and why Surah-align exists.
- Export captures frames while the video plays, so a slow machine drops frames instead of
  stalling (the output is variable frame rate, still in sync with the audio). The glass
  caption style is the most expensive to draw.
- Whisper runs on CPU (WASM) inside the tab: roughly 15–40 s for a 35 s clip with `base`.
- The Quran text and translations are bundled, so nothing is fetched at runtime except the
  optional Whisper model.

## Deploy

Static site, no build. `vercel deploy --prod` from this folder, or drag it into the Vercel
dashboard. Nothing else to configure.
