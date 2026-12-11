// Whisper runs here, off the main thread, so the editor never freezes.
// Tries WebGPU first (much faster on Apple silicon and recent GPUs), falls back to WASM.

const TRANSFORMERS = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.5';

let pipe = null;
let readyKey = null;          // `${model}|${device}`
let mod = null;

const post = (m) => self.postMessage(m);

async function getModule() {
  if (!mod) {
    mod = await import(TRANSFORMERS);
    mod.env.allowLocalModels = false;
    mod.env.useBrowserCache = true;
  }
  return mod;
}

function progressTracker() {
  const files = new Map();
  let lastPost = 0;
  return (p) => {
    if (!p || !p.file) return;
    if (p.status === 'progress' || p.status === 'done') {
      const total = p.total || files.get(p.file)?.total || 0;
      const loaded = p.status === 'done' ? total : (p.loaded || 0);
      if (total) files.set(p.file, { loaded, total });
    }
    const now = Date.now();
    if (now - lastPost < 120) return;
    lastPost = now;
    let loaded = 0;
    let total = 0;
    for (const v of files.values()) { loaded += v.loaded; total += v.total; }
    post({
      type: 'download',
      pct: total ? Math.min(1, loaded / total) : 0,
      file: p.file,
      loadedMB: loaded / 1048576,
      totalMB: total / 1048576,
    });
  };
}

async function hasWebGPU() {
  try {
    if (!self.navigator?.gpu) return false;
    const adapter = await self.navigator.gpu.requestAdapter();
    if (!adapter) return false;
    // A software adapter (SwiftShader, llvmpipe) is far slower than WASM, so skip it.
    if (adapter.isFallbackAdapter) return false;
    let info = adapter.info;
    if (!info && adapter.requestAdapterInfo) info = await adapter.requestAdapterInfo();
    const tag = `${info?.vendor || ''} ${info?.architecture || ''} ${info?.description || ''}`.toLowerCase();
    if (/swiftshader|software|llvmpipe|microsoft basic|cpu/.test(tag)) return false;
    return true;
  } catch {
    return false;
  }
}

/** Load the pipeline, trying GPU first then CPU. */
async function load(model) {
  const m = await getModule();
  const gpu = await hasWebGPU();
  const attempts = [];
  if (gpu) {
    attempts.push({ device: 'webgpu', dtype: { encoder_model: 'fp32', decoder_model_merged: 'q4' } });
    attempts.push({ device: 'webgpu', dtype: { encoder_model: 'fp32', decoder_model_merged: 'fp32' } });
  }
  attempts.push({ device: 'wasm', dtype: 'q8' });

  let lastErr = null;
  for (const a of attempts) {
    const key = `${model}|${a.device}|${JSON.stringify(a.dtype)}`;
    if (pipe && readyKey === key) return { device: a.device };
    post({ type: 'status', text: `loading ${model.split('/').pop()} on ${a.device}` });
    try {
      pipe = await m.pipeline('automatic-speech-recognition', model, {
        device: a.device,
        dtype: a.dtype,
        progress_callback: progressTracker(),
      });
      readyKey = key;
      post({ type: 'backend', device: a.device });
      return { device: a.device };
    } catch (e) {
      lastErr = e;
      pipe = null;
      post({ type: 'status', text: `${a.device} unavailable, trying next backend` });
    }
  }
  throw lastErr || new Error('could not load the speech model');
}

async function transcribe({ model, pcm }) {
  if (!pcm || !pcm.length) throw new Error('no audio');
  const { device } = await load(model);

  const seconds = pcm.length / 16000;
  // A rough step budget so the bar moves while decoding; the real work is the tokens.
  const expectedSteps = Math.max(60, Math.round(seconds * 6));
  let steps = 0;
  let lastPost = 0;

  post({ type: 'status', text: `transcribing on ${device} · ${seconds.toFixed(0)}s of audio` });
  const out = await pipe(pcm, {
    language: 'ar',
    task: 'transcribe',
    chunk_length_s: 30,
    stride_length_s: 5,
    return_timestamps: true,
  });

  post({
    type: 'result',
    device,
    text: out.text || '',
    chunks: (out.chunks || []).map((c) => ({
      start: c.timestamp?.[0] ?? 0,
      end: c.timestamp?.[1] ?? ((c.timestamp?.[0] ?? 0) + 3),
      text: c.text || '',
    })),
  });
}

self.onmessage = async (e) => {
  const msg = e.data || {};
  try {
    if (msg.type === 'transcribe') await transcribe(msg);
    else if (msg.type === 'ping') post({ type: 'pong' });
  } catch (err) {
    post({ type: 'error', message: (err && err.message) || String(err) });
  }
};
