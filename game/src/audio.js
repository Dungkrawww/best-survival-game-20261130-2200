// audio.js — tiny synthesised sound effects, no audio files at all.
// One job: turn game events into short WebAudio blips. Silence is the
// default until the first user gesture creates the context.

let ctx = null;
let muted = false;

export function setMuted(m) {
  muted = m;
}
export function isMuted() {
  return muted;
}

function ac() {
  if (!ctx) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
    } catch {
      return null;
    }
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function tone(freq, dur, type, vol, slideTo) {
  if (muted) return;
  const c = ac();
  if (!c) return;
  const t0 = c.currentTime;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(gain);
  gain.connect(c.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise(dur, vol, low) {
  if (muted) return;
  const c = ac();
  if (!c) return;
  const t0 = c.currentTime;
  const len = Math.floor(c.sampleRate * dur);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = c.createBufferSource();
  src.buffer = buf;
  const filter = c.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = low || 1200;
  const gain = c.createGain();
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(c.destination);
  src.start(t0);
}

export const sfx = {
  chop() { noise(0.09, 0.25, 900); tone(140, 0.08, 'triangle', 0.12, 70); },
  mine() { noise(0.07, 0.22, 2400); tone(320, 0.06, 'square', 0.05, 180); },
  pickup() { tone(660, 0.09, 'sine', 0.14, 990); },
  eat() { tone(420, 0.12, 'sine', 0.16, 300); tone(560, 0.1, 'sine', 0.1, 700); },
  craft() { tone(523, 0.12, 'triangle', 0.16); tone(784, 0.16, 'triangle', 0.14); },
  fire() { noise(0.35, 0.12, 500); tone(220, 0.3, 'sawtooth', 0.04, 90); },
  hurt() { tone(180, 0.22, 'sawtooth', 0.2, 60); noise(0.12, 0.15, 700); },
  wolfDie() { tone(300, 0.3, 'sawtooth', 0.14, 70); },
  growl() { tone(90, 0.5, 'sawtooth', 0.1, 55); },
  dawn() { tone(392, 0.25, 'sine', 0.12); tone(523, 0.3, 'sine', 0.12); tone(659, 0.4, 'sine', 0.1); },
  dusk() { tone(330, 0.3, 'sine', 0.1); tone(247, 0.4, 'sine', 0.1); },
  denied() { tone(160, 0.12, 'square', 0.08, 120); },
  gameover() { tone(392, 0.3, 'triangle', 0.14, 370); tone(311, 0.35, 'triangle', 0.14, 290); tone(233, 0.7, 'triangle', 0.14, 180); },
};
