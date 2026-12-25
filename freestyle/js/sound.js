// Optional sound, made here with Web Audio: water, ships' horns, a bell. Off until the visitor asks.
(() => {
  'use strict';
  const { HL } = window;
  const { desk } = HL;
  let ctx = null;
  let master;
  let on = false;

  function build() {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
    // Water: soft noise, swelling slowly.
    const length = ctx.sampleRate * 4;
    const fade = 4000;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let brown = 0;
    for (let i = 0; i < length; i++) { brown = (brown + 0.03 * (Math.random() * 2 - 1)) / 1.03; data[i] = brown * 3.2; }
    for (let i = 0; i < fade; i++) { const k = i / fade; data[i] = data[i] * k + data[length - fade + i] * (1 - k); }
    [[420, 0.16, 0.11], [1500, 0.05, 0.17]].forEach(([frequency, level, speed]) => {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.loopEnd = (length - fade) / ctx.sampleRate;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = frequency;
      filter.Q.value = 0.6;
      const gain = ctx.createGain();
      gain.gain.value = level;
      const wave = ctx.createOscillator();
      wave.frequency.value = speed;
      const depth = ctx.createGain();
      depth.gain.value = level * 0.6;
      wave.connect(depth).connect(gain.gain);
      source.connect(filter).connect(gain).connect(master);
      source.start();
      wave.start();
    });
  }
  // The longer the ship, the deeper the horn.
  function horn(length, seconds = 1.5, level = 0.12) {
    if (!on) return;
    const t = ctx.currentTime + 0.02;
    const root = 190 - (length / 400) * 118;
    const out = ctx.createGain();
    const soft = ctx.createBiquadFilter();
    soft.type = 'lowpass';
    soft.frequency.value = root * 6;
    out.gain.setValueAtTime(0, t);
    out.gain.linearRampToValueAtTime(level, t + 0.14);
    out.gain.setValueAtTime(level, t + seconds);
    out.gain.exponentialRampToValueAtTime(0.0006, t + seconds + 1.1);
    [1, 1.189, 1.498].forEach((k, i) => {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(root * k * 0.97, t);
      o.frequency.linearRampToValueAtTime(root * k, t + 0.2);
      o.detune.value = i * 4;
      o.connect(soft);
      o.start(t);
      o.stop(t + seconds + 1.2);
    });
    soft.connect(out).connect(master);
  }
  function bell(times = 1, level = 0.1) {
    if (!on) return;
    for (let i = 0; i < times; i++) {
      const t = ctx.currentTime + 0.02 + i * 0.34;
      [[784, 1], [1568, 0.5], [2352, 0.28], [3310, 0.16], [4210, 0.08]].forEach(([f, k]) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.frequency.value = f;
        g.gain.setValueAtTime(level * k, t);
        g.gain.exponentialRampToValueAtTime(0.0004, t + 2.4 * (0.4 + k * 0.6));
        o.connect(g).connect(master);
        o.start(t);
        o.stop(t + 2.6);
      });
    }
  }
  function toggle() {
    if (!ctx) build();
    on = !on;
    ctx.resume();
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setTargetAtTime(on ? 0.9 : 0, ctx.currentTime, on ? 0.4 : 0.12);
    if (on) bell(1, 0.06);
    return on;
  }
  // A horn when a vessel sails, a bell when one comes alongside, but not during a fast scrub.
  let last = 0;
  let quiet = 0;
  function frame(h) {
    if (on && h > last && h - last < 0.12 && performance.now() > quiet) {
      const passed = (t) => t > last && t <= h;
      const event = desk.calls.find((c) => { const v = desk.voyages.get(c.id); return passed(v.leaveAt) || passed(v.berthAt); });
      if (event) {
        if (passed(desk.voyages.get(event.id).leaveAt)) horn(event.length, 1.2, 0.07);
        else bell(2, 0.05);
        quiet = performance.now() + 900;
      }
    }
    last = h;
  }
  function sleep(hidden) { if (ctx && on) { if (hidden) ctx.suspend(); else ctx.resume(); } }
  desk.on('select', ({ id, from }) => { if (id && from !== 'link') horn(desk.call(id).length, 0.35, 0.05); });
  HL.sound = { toggle, frame, bell, horn, sleep };
})();
