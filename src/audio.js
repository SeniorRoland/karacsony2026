/** Minden hang helyben szintetizált: szél, száncsengő, zenedoboz (Csendes éj, 1818). */
export function createAudio() {
  let ctx, master, wind, windGain, noise, nextBell = 0, nextNote = 0, noteI = 0, muted = false;
  const N = { G4: 392, A4: 440, B4: 493.9, C5: 523.3, D5: 587.3, E5: 659.3, F5: 698.5, G5: 784, F4: 349.2, E4: 329.6 };
  const SONG = 'G4 1.5,A4 .5,G4 1,E4 3,G4 1.5,A4 .5,G4 1,E4 3,D5 2,D5 1,B4 3,C5 2,C5 1,G4 3,A4 2,A4 1,C5 1.5,B4 .5,A4 1,G4 1.5,A4 .5,G4 1,E4 3,A4 2,A4 1,C5 1.5,B4 .5,A4 1,G4 1.5,A4 .5,G4 1,E4 3,D5 2,D5 1,F5 1.5,D5 .5,B4 1,C5 3,E5 3,C5 1.5,G4 .5,E4 1,G4 1.5,F4 .5,E4 1,C5 6'.split(',').map((s) => { const [n, d] = s.split(' '); return [N[n], +d]; });
  const ping = (f, t, vol, dec, type = 'sine') => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.004); g.gain.exponentialRampToValueAtTime(1e-4, t + dec); o.connect(g).connect(master); o.start(t); o.stop(t + dec); };
  const box = (f, t, v) => { ping(f * 2, t, v, 1.9); ping(f * 4, t, v * 0.3, 0.9); ping(f * 8.02, t, v * 0.1, 0.3); };
  return {
    start() {
      if (ctx) return; ctx = new AudioContext(); master = ctx.createGain(); master.gain.value = 0.7; master.connect(ctx.destination);
      const b = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      noise = ctx.createBufferSource(); noise.buffer = b; noise.loop = true; wind = ctx.createBiquadFilter(); wind.type = 'bandpass'; wind.Q.value = 0.7; windGain = ctx.createGain(); windGain.gain.value = 0; noise.connect(wind).connect(windGain).connect(master); noise.start();
      nextBell = ctx.currentTime + 0.2; nextNote = ctx.currentTime + 2;
    },
    update(speed, effort) {
      if (!ctx || ctx.state !== 'running') return; const t = ctx.currentTime;
      wind.frequency.setTargetAtTime(260 + speed * 16 + 90 * Math.sin(t * 0.7), t, 0.3); windGain.gain.setTargetAtTime(0.03 + speed * 0.0028, t, 0.3);
      if (nextBell < t - 0.5) nextBell = t; if (nextNote < t - 1) nextNote = t;
      while (nextBell < t + 0.15) { for (const f of [4180, 5230, 6120, 7340]) ping(f * (0.985 + Math.random() * 0.03), nextBell + Math.random() * 0.02, 0.012 + Math.random() * 0.01, 0.16 + Math.random() * 0.14, 'triangle'); nextBell += (6.283 / (7 + effort * 3.5)) / 2; }
      while (nextNote < t + 0.2) { const [f, d] = SONG[noteI]; box(f, nextNote, 0.055); if (d >= 1.5) box(f / 2, nextNote + 0.02, 0.03); nextNote += d * 0.62; if (++noteI === SONG.length) { noteI = 0; nextNote += 5; } }
    },
    chime() { if (ctx) [1046, 1318, 1568, 2093].forEach((f, i) => ping(f, ctx.currentTime + i * 0.085, 0.1, 1.2)); },
    thud() { if (ctx) ping(130, ctx.currentTime, 0.18, 0.22); },
    whoosh() { if (ctx) ping(520, ctx.currentTime, 0.05, 0.2, 'triangle'); },
    toggle() { muted = !muted; if (ctx) master.gain.setTargetAtTime(muted ? 0 : 0.7, ctx.currentTime, 0.05); return muted; },
    suspend(s) { if (ctx) s ? ctx.suspend() : ctx.resume(); },
  };
}
