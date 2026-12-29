/* ==========================================================================
   FolioPress — Subtle Web Audio Paper-Turn Synthesizer
   Zero external audio assets required; crisp, restrained tactile sound.
   ========================================================================== */

let audioCtx = null;

function ensureContext() {
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function playPageFlipSound(mode = 'curl') {
  const ctx = ensureContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const duration = mode === 'hardcover' ? 0.24 : 0.19;
  const sampleCount = Math.floor(ctx.sampleRate * duration);
  const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
  const data = buffer.getChannelData(0);

  // Soft shaped noise burst simulating crisp paper fiber sliding
  let last = 0;
  for (let i = 0; i < sampleCount; i++) {
    const t = i / sampleCount;
    const white = Math.random() * 2 - 1;
    // Slight pink-ish smoothing
    last = (last + 0.09 * white) / 1.09;
    const env = Math.sin(Math.PI * Math.pow(t, 0.72)) * (1 - t * 0.22);
    data[i] = last * env * 2.4;
  }

  const noise = ctx.createBufferSource();
  noise.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(mode === 'hardcover' ? 680 : 1450, now);
  filter.frequency.exponentialRampToValueAtTime(mode === 'hardcover' ? 320 : 2800, now + duration * 0.65);
  filter.frequency.exponentialRampToValueAtTime(mode === 'hardcover' ? 190 : 900, now + duration);
  filter.Q.value = mode === 'hardcover' ? 1.1 : 1.7;

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(mode === 'hardcover' ? 0.13 : 0.085, now + 0.035);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

  noise.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  noise.start(now);

  // Add subtle muffled board thud for hardcover books
  if (mode === 'hardcover') {
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(108, now + 0.12);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.24);
    oscGain.gain.setValueAtTime(0.001, now + 0.12);
    oscGain.gain.linearRampToValueAtTime(0.08, now + 0.135);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(now + 0.12);
    osc.stop(now + 0.25);
  }
}
