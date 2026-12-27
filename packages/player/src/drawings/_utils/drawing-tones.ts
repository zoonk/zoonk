import { type DRAWING_SOUNDS } from "@zoonk/core/library/drawings/drawing-contract";
import { getActivityAudioContext } from "../../activities/_utils/activity-audio";

type DrawingSound = (typeof DRAWING_SOUNDS)[number];

const TONES: Record<DrawingSound, { hertz: number; seconds: number }> = {
  click: { hertz: 1900, seconds: 0.03 },
  ding: { hertz: 1318, seconds: 0.42 },
  dong: { hertz: 784, seconds: 0.48 },
  pop: { hertz: 620, seconds: 0.07 },
  thud: { hertz: 130, seconds: 0.14 },
};

const FLOOR = 0.0001;
const PEAK = 0.14;
const ATTACK_SECONDS = 0.006;
const TAIL_SECONDS = 0.05;

/** Silent until a press starts the shared clock (`startActivityAudio`). */
export function playDrawingTone(sound: DrawingSound): void {
  const context = getActivityAudioContext();

  if (context.state !== "running") {
    return;
  }

  const { hertz, seconds } = TONES[sound];
  const { currentTime } = context;
  const tone = context.createOscillator();
  const level = context.createGain();

  tone.frequency.value = hertz;
  level.gain.setValueAtTime(FLOOR, currentTime);
  level.gain.exponentialRampToValueAtTime(PEAK, currentTime + ATTACK_SECONDS);
  level.gain.exponentialRampToValueAtTime(FLOOR, currentTime + seconds);
  tone.connect(level).connect(context.destination);
  tone.start(currentTime);
  tone.stop(currentTime + seconds + TAIL_SECONDS);
}
