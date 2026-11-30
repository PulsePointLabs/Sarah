// Native MP4 buffering with speed-aware hysteresis. Sources stay on the private
// server; no duplicate downloads, transcoding, or changes to frame timestamps.
export function bufferedVideoSeconds(video) {
  const at = Number(video.currentTime) || 0;
  for (let i = 0; i < video.buffered.length; i++) {
    if (video.buffered.start(i) <= at + .1 && video.buffered.end(i) > at) return video.buffered.end(i) - at;
  }
  return 0;
}

export function videoBufferTarget(rate, stalled = false) {
  return Math.min(36, Math.max(3, (Number(rate) || 1) * (stalled ? 6 : 2)));
}

export function createVideoPlaybackBuffer(video, { onState = () => {}, now = () => Date.now(), pollMs = 150 } = {}) {
  let holding = false, intended = !video.paused, internalPauses = 0, startedAt = 0, target = 0, disposed = false, releasing = false;
  const remote = () => /^https?:/i.test(video.currentSrc || video.src || '');
  const enabled = () => remote() && video.playbackRate >= 2;
  const emit = () => onState({ waiting: holding, ahead: bufferedVideoSeconds(video), target, rate: video.playbackRate });
  const cancel = () => { intended = false; holding = false; emit(); };
  const playFailed = error => { if (error?.name === 'AbortError' && holding) return; cancel(); };
  const hold = stalled => {
    if (!enabled() || video.ended) return;
    if (!holding) { startedAt = now(); target = videoBufferTarget(video.playbackRate, stalled); }
    holding = intended = true;
    if (!video.paused) { internalPauses++; video.pause(); }
    emit();
  };
  const tick = () => {
    if (disposed || !holding) return;
    const ahead = bufferedVideoSeconds(video);
    const remaining = Number.isFinite(video.duration) ? Math.max(0, video.duration - video.currentTime) : Infinity;
    const enough = ahead >= Math.min(target, remaining - .1);
    // Chromium may cap the MP4 memory buffer below our target. Do not deadlock
    // a high-bitrate clip; resume a smaller reserve after a bounded wait.
    const limited = now() - startedAt >= 12000 && ahead >= Math.max(1, video.playbackRate);
    if (!video.seeking && video.readyState >= 3 && (enough || limited || !enabled())) {
      holding = false; emit();
      if (intended) { releasing = true; void video.play().catch(() => { releasing = false; cancel(); }); }
    } else emit();
  };
  const onPlay = () => {
    intended = true;
    if (releasing) { releasing = false; return; }
    if (enabled() && bufferedVideoSeconds(video) < Math.min(videoBufferTarget(video.playbackRate), Math.max(0, (Number.isFinite(video.duration) ? video.duration - video.currentTime - .1 : Infinity)))) hold(false);
  };
  const onPause = () => { if (internalPauses) internalPauses--; else cancel(); };
  const onWaiting = () => { if (intended && !video.paused) hold(true); };
  const onSeeking = () => { if (intended) hold(false); };
  const onRate = () => { if (holding) { target = videoBufferTarget(video.playbackRate, true); tick(); } else if (intended) onPlay(); };
  const handlers = { play: onPlay, pause: onPause, waiting: onWaiting, stalled: onWaiting, seeking: onSeeking, ratechange: onRate, progress: tick, canplay: tick, seeked: tick, ended: cancel, emptied: cancel, error: cancel };
  video.preload = 'auto';
  for (const [event, fn] of Object.entries(handlers)) video.addEventListener(event, fn);
  emit();
  if (intended) onPlay();
  const timer = setInterval(tick, pollMs);
  return {
    get intendedPlaying() { return intended; },
    pause() { cancel(); video.pause(); },
    toggle() { if (intended || !video.paused) this.pause(); else void video.play().catch(playFailed); },
    dispose() { disposed = true; clearInterval(timer); for (const [event, fn] of Object.entries(handlers)) video.removeEventListener(event, fn); },
  };
}
