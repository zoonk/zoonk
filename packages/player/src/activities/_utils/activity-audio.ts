/** A browser can keep sound from ever starting, as during a phone call: past this, a screen goes on without it. */
export const SOUND_WAIT_MS = 4000;

const clock: { context: AudioContext | null } = { context: null };

export function getActivityAudioContext(): AudioContext {
  clock.context ??= new AudioContext();
  return clock.context;
}

/** Screens call it through `useActivityAudio`. */
export async function startActivityAudio(): Promise<AudioContext> {
  const context = getActivityAudioContext();

  // Safari also leaves it "interrupted" when a call or another app takes the sound.
  if (context.state !== "running") {
    await context.resume();
  }

  return context;
}

const CLICK_SECONDS = 0.05;
const CLICK_ATTACK = 0.002;
const CLICK_FLOOR = 0.0001;

export function scheduleClick({
  context,
  kind,
  time,
}: {
  context: AudioContext;
  kind: "accent" | "beat" | "hit";
  time: number;
}): OscillatorNode {
  const frequency = { accent: 1760, beat: 1320, hit: 2400 }[kind];
  const peak = { accent: 0.5, beat: 0.3, hit: 0.6 }[kind];
  const oscillator = context.createOscillator();
  const gain = context.createGain();

  oscillator.type = kind === "hit" ? "triangle" : "sine";
  oscillator.frequency.setValueAtTime(frequency, time);
  gain.gain.setValueAtTime(CLICK_FLOOR, time);
  gain.gain.exponentialRampToValueAtTime(peak, time + CLICK_ATTACK);
  gain.gain.exponentialRampToValueAtTime(CLICK_FLOOR, time + CLICK_SECONDS);
  oscillator.connect(gain).connect(context.destination);
  oscillator.start(time);
  oscillator.stop(time + CLICK_SECONDS);
  return oscillator;
}

/** Clicks a run scheduled ahead keep sounding on the shared clock until they're stopped. */
export function silenceClicks(clicks: readonly OscillatorNode[]): void {
  clicks.forEach((click) => click.stop());
}

export function stopRun<T extends { clicks: OscillatorNode[]; frame: number }>(run: {
  current: T | null;
}): T | null {
  const current = run.current;
  run.current = null;

  if (current) {
    cancelAnimationFrame(current.frame);
    silenceClicks(current.clicks);
  }

  return current;
}
