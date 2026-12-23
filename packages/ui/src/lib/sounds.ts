import { SOUND_FILES } from "./sound-files";
import { SOUNDS, type Sound, type SoundHaptic, type SoundName } from "./sound-score";

export { SOUNDS, type SoundName } from "./sound-score";

const HEAVY_MS = 28;
const LIGHT_MS = 10;
const RIGID_MS = 16;
const SELECTION_MS = 4;
const SOFT_MS = 6;
const SUCCESS_TAP_MS = 12;
const SUCCESS_GAP_MS = 70;
const SUCCESS_SECOND_TAP_MS = 18;

const VIBRATION_MS: Record<SoundHaptic, readonly number[]> = {
  heavy: [HEAVY_MS],
  light: [LIGHT_MS],
  rigid: [RIGID_MS],
  selection: [SELECTION_MS],
  soft: [SOFT_MS],
  success: [SUCCESS_TAP_MS, SUCCESS_GAP_MS, SUCCESS_SECOND_TAP_MS],
};

/** A sound that isn't ready this soon after its moment is dropped, never played late. */
const LATE_MS = 150;

const state: {
  context: AudioContext | null;
  decoded: Map<SoundName, AudioBuffer>;
  holds: number;
  loading: Map<SoundName, Promise<AudioBuffer | null>>;
  playing: Set<SoundName>;
} = { context: null, decoded: new Map(), holds: 0, loading: new Map(), playing: new Set() };

function getContext(): AudioContext | null {
  if (typeof globalThis.AudioContext !== "function") {
    return null;
  }

  state.context ??= new AudioContext();
  return state.context;
}

function load(name: SoundName): Promise<AudioBuffer | null> {
  const context = getContext();
  const loading = state.loading.get(name);

  if (!context) {
    return Promise.resolve(null);
  }

  if (loading) {
    return loading;
  }

  const next = fetch(SOUND_FILES[name])
    .then((response) => {
      if (!response.ok) {
        throw new Error(`No sound at ${response.url}`);
      }

      return response.arrayBuffer();
    })
    .then((bytes) => context.decodeAudioData(bytes))
    .then((buffer) => {
      state.decoded.set(name, buffer);
      return buffer;
    })
    .catch(() => {
      state.loading.delete(name);
      return null;
    });

  state.loading.set(name, next);
  return next;
}

/** Call it as a task opens with the sounds it can play, so each plays on its moment. */
export function preloadSounds(names: readonly SoundName[]) {
  for (const name of names) {
    void load(name);
  }
}

/** While the app plays its own audio or listens, effects are dropped; call the returned function to end the hold. */
export function holdSounds(): () => void {
  state.holds += 1;
  let released = false;

  return () => {
    if (!released) {
      released = true;
      state.holds -= 1;
    }
  };
}

function isAppAudioPlaying(): boolean {
  if (state.holds > 0) {
    return true;
  }

  return [...document.querySelectorAll<HTMLMediaElement>("audio, video")].some(
    (media) => !media.paused && !media.ended,
  );
}

export function vibrationPattern(name: SoundName): number[] {
  const pattern: number[] = [];
  let at = 0;

  for (const step of SOUNDS[name].haptics) {
    const stepAt = step.at * 1000;

    if (pattern.length > 0) {
      pattern.push(Math.max(0, stepAt - at));
    }

    const pulses = VIBRATION_MS[step.kind];
    pattern.push(...pulses);
    at = stepAt + pulses.reduce((total, pulse) => total + pulse, 0);
  }

  return pattern;
}

function vibrate(name: SoundName) {
  const pattern = vibrationPattern(name);

  if (pattern.length > 0 && typeof navigator.vibrate === "function") {
    navigator.vibrate(pattern);
  }
}

function start(context: AudioContext, name: SoundName, buffer: AudioBuffer) {
  if (state.playing.has(name) || isAppAudioPlaying()) {
    return;
  }

  const source = context.createBufferSource();
  const sound: Sound = SOUNDS[name];
  const variation = sound.variation ?? 0;
  source.buffer = buffer;
  source.playbackRate.value = 1 + (Math.random() * 2 - 1) * variation;
  source.connect(context.destination);
  state.playing.add(name);

  source.addEventListener("ended", () => {
    state.playing.delete(name);
  });

  source.start();
}

/**
 * Plays a sound once with its haptic, which follows the device's own setting. `silent` is the
 * learner's Sounds setting turned off: the haptic still plays. Every caller passes it, so no sound
 * plays past the setting. A sound never overlaps itself.
 */
export function playSound(name: SoundName, { silent }: { silent: boolean }) {
  vibrate(name);

  const context = getContext();

  if (silent || !context) {
    return;
  }

  void context.resume();
  const buffer = state.decoded.get(name);

  if (buffer) {
    start(context, name, buffer);
    return;
  }

  const askedAt = performance.now();

  void load(name).then((loaded) => {
    if (loaded && performance.now() - askedAt < LATE_MS) {
      start(context, name, loaded);
    }
  });
}
