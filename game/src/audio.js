// Tiny WebAudio synth: every sound is generated, no audio files. Sounds stay
// silent until the first user gesture creates the context (browser policy),
// and M toggles mute. The screenshot mode never creates a context.

export function createAudio() {
  let context = null;
  let muted = false;
  let master = null;

  function ensureContext() {
    if (context !== null) return context;
    try {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtor) return null;
      context = new AudioCtor();
      master = context.createGain();
      master.gain.value = 0.35;
      master.connect(context.destination);
    } catch {
      context = null;
    }
    return context;
  }

  function tone(frequency, seconds, type, volume, slideTo) {
    if (muted || !ensureContext()) return;
    const now = context.currentTime;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + seconds);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
    osc.connect(gain).connect(master);
    osc.start(now);
    osc.stop(now + seconds + 0.02);
  }

  function noiseBurst(seconds, volume, lowpass) {
    if (muted || !ensureContext()) return;
    const now = context.currentTime;
    const length = Math.max(1, Math.floor(context.sampleRate * seconds));
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const gain = context.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
    source.connect(filter).connect(gain).connect(master);
    source.start(now);
  }

  return {
    unlock() { ensureContext(); if (context && context.state === 'suspended') context.resume(); },
    toggleMute() { muted = !muted; return muted; },
    isMuted() { return muted; },
    shoot() { tone(880, 0.07, 'square', 0.10, 420); },
    enemyHit() { tone(300, 0.05, 'triangle', 0.08, 180); },
    explode() { noiseBurst(0.28, 0.30, 900); tone(140, 0.22, 'sawtooth', 0.12, 50); },
    bossExplode() { noiseBurst(0.7, 0.45, 600); tone(90, 0.6, 'sawtooth', 0.18, 30); },
    hurt() { tone(220, 0.25, 'sawtooth', 0.22, 70); noiseBurst(0.2, 0.2, 700); },
    pickup() { tone(660, 0.09, 'sine', 0.16); setTimeout(() => tone(990, 0.12, 'sine', 0.16), 60); },
    cometSafe() { tone(523, 0.12, 'sine', 0.16); setTimeout(() => tone(784, 0.14, 'sine', 0.16), 90); setTimeout(() => tone(1046, 0.2, 'sine', 0.16), 190); },
    waveClear() { tone(440, 0.1, 'triangle', 0.14); setTimeout(() => tone(587, 0.16, 'triangle', 0.14), 90); },
    gameOver() { tone(392, 0.25, 'triangle', 0.18, 370); setTimeout(() => tone(330, 0.25, 'triangle', 0.18, 311), 240); setTimeout(() => tone(262, 0.45, 'triangle', 0.18, 196), 480); },
  };
}
