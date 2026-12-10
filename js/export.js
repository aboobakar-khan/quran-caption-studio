// Export: frame-accurate MP4 (WebCodecs + mp4-muxer) with a WebM/MediaRecorder fallback.
// Both paths render the same canvas the preview uses, so the export matches the editor exactly.

const AVC_CANDIDATES = ['avc1.640034', 'avc1.640033', 'avc1.64002a', 'avc1.640028', 'avc1.42E01E'];

async function pickAvc(width, height, bitrate, framerate) {
  if (typeof VideoEncoder === 'undefined') return null;
  for (const codec of AVC_CANDIDATES) {
    const cfg = { codec, width, height, bitrate, framerate, avc: { format: 'avc' } };
    try {
      const s = await VideoEncoder.isConfigSupported(cfg);
      if (s.supported) return cfg;
    } catch (e) { /* try next */ }
  }
  return null;
}

async function toStereo48k(audioBuffer, duration) {
  const rate = 48000;
  const len = Math.ceil(duration * rate);
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const ctx = new OAC(2, len, rate);
  const src = ctx.createBufferSource();
  src.buffer = audioBuffer;
  src.connect(ctx.destination);
  src.start();
  return ctx.startRendering();
}

function seekTo(video, t) {
  return new Promise((resolve) => {
    let done = false;
    const finish = () => { if (!done) { done = true; video.removeEventListener('seeked', finish); resolve(); } };
    video.addEventListener('seeked', finish);
    video.currentTime = Math.min(t, Math.max(0, video.duration - 0.001));
    setTimeout(finish, 1200);
  });
}

/**
 * Render an MP4. drawFrame(time) paints the canvas for that moment.
 */
export async function exportMP4({
  video, duration, width, height, fps = 30, bitrate = 18_000_000,
  audioBuffer, drawFrame, mode = 'realtime', onProgress = () => {}, onStatus = null, shouldStop = () => false,
}) {
  const { Muxer, ArrayBufferTarget } = await import('../vendor/mp4-muxer.mjs');

  const vcfg = await pickAvc(width, height, bitrate, fps);
  if (!vcfg) throw new Error('H.264 encoding is not available in this browser — use WebM.');

  const hasAudio = !!audioBuffer && typeof AudioEncoder !== 'undefined';
  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: { codec: 'avc', width, height, frameRate: fps },
    audio: hasAudio ? { codec: 'aac', numberOfChannels: 2, sampleRate: 48000 } : undefined,
    fastStart: 'in-memory',
    firstTimestampBehavior: 'offset',
  });

  let vErr = null;
  const videoEncoder = new VideoEncoder({
    output: (chunk, meta) => { try { muxer.addVideoChunk(chunk, meta); } catch (e) { vErr = e; } },
    error: (e) => { vErr = e; },
  });
  videoEncoder.configure(vcfg);

  // ---- audio first (exact, independent of video capture) ----
  let audioEncoder = null;
  let audioDone = Promise.resolve();
  if (hasAudio) {
    const rendered = await toStereo48k(audioBuffer, duration);
    const L = rendered.getChannelData(0);
    const R = rendered.getChannelData(1);
    let aErr = null;
    audioEncoder = new AudioEncoder({
      output: (chunk, meta) => { try { muxer.addAudioChunk(chunk, meta); } catch (e) { aErr = e; } },
      error: (e) => { aErr = e; },
    });
    const aCfg = { codec: 'mp4a.40.2', sampleRate: 48000, numberOfChannels: 2, bitrate: 192000 };
    const supported = await AudioEncoder.isConfigSupported(aCfg).catch(() => ({ supported: false }));
    if (supported.supported) {
      audioEncoder.configure(aCfg);
      audioDone = (async () => {
        const CH = 1024;
        const total = L.length;
        for (let off = 0; off < total; off += CH) {
          const n = Math.min(CH, total - off);
          const data = new Float32Array(n * 2);
          data.set(L.subarray(off, off + n), 0);
          data.set(R.subarray(off, off + n), n);
          const ad = new AudioData({
            format: 'f32-planar', sampleRate: 48000, numberOfFrames: n, numberOfChannels: 2,
            timestamp: Math.round((off / 48000) * 1e6), data,
          });
          audioEncoder.encode(ad);
          ad.close();
          if (off % (CH * 200) === 0) await new Promise((r) => setTimeout(r, 0));
        }
        await audioEncoder.flush();
        if (aErr) throw aErr;
      })();
    } else {
      audioEncoder = null;
    }
  }

  // ---- video ----
  const frameDurUs = Math.round(1e6 / fps);
  let encoded = 0;
  const encodeCanvasFrame = (t) => {
    drawFrame(t);
    const frame = new VideoFrame(drawFrame.canvas, {
      timestamp: Math.round(t * 1e6),
      duration: frameDurUs,
    });
    videoEncoder.encode(frame, { keyFrame: encoded % (fps * 2) === 0 });
    frame.close();
    encoded++;
    onProgress(Math.min(0.99, encoded / Math.max(1, Math.round(duration * fps))));
  };

  const wasMuted = video.muted;
  video.muted = true;
  onProgress(0);
  if (onStatus) onStatus(`audio track ${hasAudio ? 'encoding' : 'skipped'}`);

  if (mode === 'precise') {
    const total = Math.max(1, Math.round(duration * fps));
    for (let i = 0; i < total; i++) {
      if (shouldStop()) break;
      await seekTo(video, i / fps);
      encodeCanvasFrame(i / fps);
      if (videoEncoder.encodeQueueSize > 6) await new Promise((r) => setTimeout(r, 8));
    }
  } else {
    await seekTo(video, 0);
    await video.play();
    await new Promise((resolve) => {
      let last = -1, done = false;
      const finish = () => {
        if (done) return;
        done = true;
        clearTimeout(watchdog);
        video.removeEventListener('ended', finish);
        resolve();
      };
      // rVFC stops firing once the element ends, so 'ended' has to close the loop.
      const watchdog = setTimeout(finish, duration * 1000 + 15000);
      video.addEventListener('ended', finish);
      const step = (now, meta) => {
        if (done) return;
        if (shouldStop() || video.ended || video.currentTime >= duration - 1e-3) { finish(); return; }
        const t = meta && typeof meta.mediaTime === 'number' ? meta.mediaTime : video.currentTime;
        if (t !== last) { last = t; encodeCanvasFrame(t); }
        video.requestVideoFrameCallback(step);
      };
      if ('requestVideoFrameCallback' in video) video.requestVideoFrameCallback(step);
      else {
        const loop = () => {
          if (done) return;
          if (shouldStop() || video.ended || video.currentTime >= duration) { finish(); return; }
          encodeCanvasFrame(video.currentTime);
          requestAnimationFrame(loop);
        };
        requestAnimationFrame(loop);
      }
    });
    video.pause();
  }

  video.muted = wasMuted;
  if (onStatus) onStatus(`frames captured: ${encoded}`);
  await videoEncoder.flush();
  videoEncoder.close();
  if (onStatus) onStatus('video flushed');
  await audioDone;
  if (onStatus) onStatus('audio flushed');
  if (audioEncoder) { try { audioEncoder.close(); } catch (e) {} }
  if (vErr) throw vErr;

  muxer.finalize();
  if (onStatus) onStatus('muxed');
  onProgress(1);
  return new Blob([target.buffer], { type: 'video/mp4' });
}

/** WebM via MediaRecorder — the fallback when WebCodecs H.264 is unavailable. */
export async function exportWebM({
  video, duration, fps = 30, bitrate = 18_000_000, drawFrame, canvas, audioBuffer, onProgress = () => {}, shouldStop = () => false,
}) {
  const stream = canvas.captureStream(fps);
  const AC = window.AudioContext || window.webkitAudioContext;
  const ctx = new AC();
  let srcNode = null;
  if (audioBuffer) {
    srcNode = ctx.createBufferSource();
    srcNode.buffer = audioBuffer;
    const dest = ctx.createMediaStreamDestination();
    srcNode.connect(dest);
    srcNode.connect(ctx.destination);
    dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
  }
  const mime = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
    .find((m) => MediaRecorder.isTypeSupported(m));
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: bitrate });
  const chunks = [];
  rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };

  video.muted = true;
  await seekTo(video, 0);
  rec.start(250);
  if (srcNode) srcNode.start();
  await video.play();
  const t0 = performance.now();
  await new Promise((resolve) => {
    const loop = () => {
      const t = video.currentTime;
      drawFrame(Math.min(t, duration));
      onProgress(Math.min(0.99, t / duration));
      if (shouldStop() || video.ended || t >= duration - 1e-3 || performance.now() - t0 > duration * 1000 + 4000) { resolve(); return; }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  });
  video.pause();
  await new Promise((r) => setTimeout(r, 220));
  rec.stop();
  await new Promise((r) => { rec.onstop = r; });
  if (srcNode) { try { srcNode.stop(); } catch (e) {} }
  ctx.close();
  onProgress(1);
  return new Blob(chunks, { type: mime });
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return url;
}
