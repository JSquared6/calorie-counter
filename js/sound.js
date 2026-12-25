/* Sound effects and haptics.
   Every sound is synthesized with Web Audio: no audio files, nothing downloaded, works offline.
   One shared AudioContext, created on the first tap: phones only let a page start sound from a user gesture. */
'use strict';

const Sfx = {
  ctx: null,
  noise: null,
  // Settings → Sound effects. Off silences every sound; vibration is separate.
  on: () => !(typeof S === 'object' && S && S.settings && S.settings.sound === false),

  // Called from a tap. Creates the shared context the first time, and wakes it after the phone suspended it
  // (screen lock, a call, switching apps). A one-sample silent buffer completes the unlock on older iPhones.
  unlock() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      if (!Sfx.ctx) {
        // iPhone (iOS 17+): mix with the user's own music instead of pausing it, and follow the silent switch
        try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; } catch (e) { }
        Sfx.ctx = new AC();
      }
      const a = Sfx.ctx;
      if (a.state !== 'running') a.resume().catch(() => { });
      const s = a.createBufferSource(); s.buffer = a.createBuffer(1, 1, 22050); s.connect(a.destination); s.start(0);
    } catch (e) { }
  },
  // Only play into a running context. A suspended one queues the sound and plays it late (e.g. on unlock).
  ready() { return Sfx.on() && !!Sfx.ctx && Sfx.ctx.state === 'running'; },

  // One note: fast attack, exponential fade (no click at the end). `at` is seconds from now.
  note(f, at, dur, vol, type) {
    const a = Sfx.ctx, t = a.currentTime + at, o = a.createOscillator(), g = a.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(f, t);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + dur + 0.03);
  },
  // A plain tone (timer beeps, countdown pips).
  tone(f, dur, vol) { if (!Sfx.ready()) return; try { Sfx.note(f, 0, dur, vol, 'sine'); } catch (e) { } },
  // Crisp, quiet mechanical click: a short band-passed noise burst plus a tiny high tick. Checkboxes, steppers.
  click() {
    if (!Sfx.ready()) return;
    try {
      const a = Sfx.ctx;
      if (!Sfx.noise) {
        const n = a.createBuffer(1, Math.round(a.sampleRate * 0.03), a.sampleRate), d = n.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 4);
        Sfx.noise = n;
      }
      const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
      s.buffer = Sfx.noise; f.type = 'bandpass'; f.frequency.value = 3200; f.Q.value = 1.2; g.gain.value = 0.3;
      s.connect(f); f.connect(g); g.connect(a.destination); s.start();
      Sfx.note(1800, 0, 0.025, 0.035, 'triangle');
    } catch (e) { }
  },
  // Clean two-tone chime (A5 then E6, with a soft bell overtone): a timer is over.
  chime() {
    if (!Sfx.ready()) return;
    try { [[880, 0], [1318.5, 0.18]].forEach(([f, at]) => { Sfx.note(f, at, 0.55, 0.16, 'sine'); Sfx.note(f * 2, at, 0.25, 0.03, 'sine'); }); } catch (e) { }
  },
  // Warm celebratory triad (C major, strummed, octave on top): something finished, a personal best.
  triad() {
    if (!Sfx.ready()) return;
    try { [261.63, 329.63, 392.0, 523.25].forEach((f, i) => Sfx.note(f, i * 0.05, 1.3, 0.085, 'triangle')); } catch (e) { }
  },
};
// Any tap, key or touch unlocks or re-wakes sound. Cheap after the first time: it only acts when sound isn't running.
['pointerdown', 'touchend', 'keydown'].forEach(t => addEventListener(t, () => { if (!Sfx.ctx || Sfx.ctx.state !== 'running') Sfx.unlock(); }, { capture: true, passive: true }));

const Haptic = {
  // Feature-detected: iPhone Safari and most computers have no vibration, so this quietly does nothing there.
  // Browsers ignore (and warn about) vibration before the first tap, so it waits for one.
  buzz(p) {
    try {
      if (typeof navigator.vibrate !== 'function') return;
      if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
      navigator.vibrate(p);
    } catch (e) { }
  },
  tap() { Haptic.buzz(10); },                    // a check-off, a stepper, start / stop
  alert() { Haptic.buzz([200, 100, 200]); },     // a timer is over
  win() { Haptic.buzz([30, 50, 30, 50, 90]); },  // done, a personal best
};
