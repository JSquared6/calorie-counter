/**
 * Sound effects and vibration.
 *
 * Every sound is made with Web Audio, so there are no audio files. One shared audio context is created on the first
 * tap, because phones only let a page start sound from a tap.
 * @module ui/sound
 */
import { state } from '../state/store.js';

/** @typedef {{ hz: number, startsIn: number, seconds: number, volume: number }} Note times in seconds, volume from 0 to 1 */

/* ---------- sound ---------- */

const SILENCE = 0.0001; // an exponential fade can't start or end at 0
const ATTACK_SECONDS = 0.008;

const SILENT_TAIL_SECONDS = 0.03; // a note plays on this long after it has faded, so its end can't be heard

/** The click: noise, from which a filter lets one pitch through, and a short high note. */
const CLICK_SECONDS = 0.03;
const CLICK_FADE = 4; // how steeply the noise dies away: a higher power is a drier click
const CLICK_FILTER = { hz: 3200, sharpness: 1.2 };
const CLICK_VOLUME = 0.3;
/** @type {Note} */
const CLICK_NOTE = { hz: 1800, startsIn: 0, seconds: 0.025, volume: 0.035 };

const UNLOCK_SAMPLE_RATE = 22050; // any rate that every phone knows will do for silence

/** C major, one note after the other, with the octave on top. */
const TRIAD_HZ = [261.63, 329.63, 392.0, 523.25];
const TRIAD_STAGGER_SECONDS = 0.05;
const TRIAD_NOTE = { seconds: 1.3, volume: 0.085 };

/**
 * Runs a piece of audio code. A sound that fails is never worth an error on screen.
 * @param {() => void} play
 */
function quietly(play) {
  try {
    play();
  } catch {
    // no sound, then
  }
}

/** The short sounds of the app. They are made here, not played from files. */
export const sounds = {
  /** @type {AudioContext | null} */
  context: null,
  /** @type {AudioBuffer | null} */
  clickNoise: null,

  /**
   * Creates the audio context the first time, and wakes it after the phone suspended it (screen lock, a call, another
   * app). Call it from a tap.
   */
  unlock() {
    quietly(() => {
      const AudioContext = window.AudioContext || /** @type {any} */ (window).webkitAudioContext;
      if (!AudioContext) return;
      if (!sounds.context) {
        mixWithOtherAudio();
        sounds.context = new AudioContext();
      }
      const { context } = sounds;
      if (context.state !== 'running') context.resume().catch(() => {});
      // one silent sample completes the unlock on older iPhones
      const source = context.createBufferSource();
      source.buffer = context.createBuffer(1, 1, UNLOCK_SAMPLE_RATE);
      source.connect(context.destination);
      source.start(0);
    });
  },

  /** A suspended context would queue the sound and play it late, so sounds only go into a running one. */
  canPlay: () => state.settings.sound !== false && sounds.context?.state === 'running',

  /** A crisp, quiet click: a short burst of noise and a tiny high tick. For adding and saving. */
  click() {
    if (!sounds.canPlay()) return;
    quietly(() => {
      const { context } = sounds;
      sounds.clickNoise ??= makeClickNoise(context);
      const source = context.createBufferSource();
      const filter = context.createBiquadFilter();
      const gain = context.createGain();
      source.buffer = sounds.clickNoise;
      filter.type = 'bandpass';
      filter.frequency.value = CLICK_FILTER.hz;
      filter.Q.value = CLICK_FILTER.sharpness;
      gain.gain.value = CLICK_VOLUME;
      source.connect(filter);
      filter.connect(gain);
      gain.connect(context.destination);
      source.start();
      playNote(context, CLICK_NOTE);
    });
  },

  /** A warm chord, for something finished. */
  triad() {
    if (!sounds.canPlay()) return;
    quietly(() => {
      TRIAD_HZ.forEach((hz, index) => {
        const startsIn = index * TRIAD_STAGGER_SECONDS;
        playNote(sounds.context, { hz, startsIn, ...TRIAD_NOTE });
      });
    });
  },
};

/** On an iPhone, plays along with the person's own music instead of pausing it, and follows the silent switch. */
function mixWithOtherAudio() {
  quietly(() => {
    const { audioSession } = /** @type {any} */ (navigator);
    if (audioSession) audioSession.type = 'ambient';
  });
}

/**
 * Noise that fades out quickly.
 * @param {AudioContext} context
 */
function makeClickNoise(context) {
  const buffer = context.createBuffer(
    1,
    Math.round(context.sampleRate * CLICK_SECONDS),
    context.sampleRate,
  );
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) {
    samples[i] = (Math.random() * 2 - 1) * (1 - i / samples.length) ** CLICK_FADE;
  }
  return buffer;
}

/**
 * One note, with a fast start and an exponential fade, so it doesn't end with a click.
 * @param {AudioContext} context
 * @param {Note} note
 */
function playNote(context, { hz, startsIn, seconds, volume }) {
  const start = context.currentTime + startsIn;
  const end = start + seconds;
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = 'triangle';
  oscillator.frequency.setValueAtTime(hz, start);
  gain.gain.setValueAtTime(SILENCE, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + ATTACK_SECONDS);
  gain.gain.exponentialRampToValueAtTime(SILENCE, end);
  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.start(start);
  oscillator.stop(end + SILENT_TAIL_SECONDS);
}

for (const type of ['pointerdown', 'touchend', 'keydown']) {
  addEventListener(
    type,
    () => {
      if (sounds.context?.state !== 'running') sounds.unlock();
    },
    { capture: true, passive: true },
  );
}

/* ---------- vibration ---------- */

/**
 * Vibrates, on phones that can. An iPhone and most computers can't, and then this does nothing.
 * @param {number | number[]} pattern
 */
function vibrate(pattern) {
  if (typeof navigator.vibrate !== 'function') return;
  // browsers warn about vibration before the first tap
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
  quietly(() => navigator.vibrate(pattern));
}

/* In milliseconds. With several numbers they are on, off, on and so forth. */
const TAP_MS = 10;
const SUCCESS_MS = [30, 50, 30, 50, 90];

/** The short vibrations of the app, on phones that can. */
export const haptics = {
  /** For every button that does something. */
  tap: () => vibrate(TAP_MS),
  /** For something finished. */
  success: () => vibrate(SUCCESS_MS),
};
