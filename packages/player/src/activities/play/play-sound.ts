import { type InstrumentId } from "@zoonk/core/library/instruments/play-contract";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { getActivityAudioContext, scheduleClick, silenceClicks } from "../_utils/activity-audio";
import { type Voice, getVoice } from "../_utils/instrument-voice";
import { type PlayNote, type PlaySound } from "./play-context";

const SCHEDULE_AHEAD = 0.03;
/** A chord sounds as one stroke across the strings, not as a block. */
const STRUM_SECONDS = 0.02;

export type InstrumentSound = PlaySound & {
  /**
   * Call it from the tap that starts the set: a browser only sounds after one. False when the sound
   * was stopped before it opened.
   */
  open: () => Promise<boolean>;
};

/** Bluetooth speakers sound late, so what's asked for `inMs` from now is sent that much earlier. */
function timeOf(inMs: number): number {
  const context = getActivityAudioContext();
  const lateness = context.outputLatency || 0;
  return context.currentTime + Math.max(SCHEDULE_AHEAD, inMs / MS_PER_SECOND - lateness);
}

/** The instrument's own sound. Until its samples arrive, or with none, the set goes on in silence. */
export function createInstrumentSound({
  instrument,
  startAudio,
}: {
  instrument: InstrumentId;
  startAudio: () => Promise<AudioContext>;
}): InstrumentSound {
  const stopId = crypto.randomUUID();
  let clicks: OscillatorNode[] = [];
  let stops = 0;
  let voice: Voice | null = null;

  function playNote({ inMs, lastsMs, midis }: PlayNote) {
    midis.forEach((note, index) => {
      voice?.start({
        duration: lastsMs / MS_PER_SECOND,
        note,
        stopId,
        time: timeOf(inMs) + index * STRUM_SECONDS,
      });
    });
  }

  return {
    click(inMs) {
      const context = getActivityAudioContext();
      clicks.push(scheduleClick({ context, kind: "beat", time: timeOf(inMs) }));
    },

    async open() {
      const stopsBefore = stops;

      const [loaded] = await Promise.all([getVoice(instrument).catch(() => null), startAudio()]);

      voice = loaded;
      return stops === stopsBefore;
    },

    play: (notes) => notes.forEach((note) => playNote(note)),

    stop() {
      stops += 1;
      silenceClicks(clicks);
      clicks = [];
      voice?.stop({ stopId });
    },
  };
}
