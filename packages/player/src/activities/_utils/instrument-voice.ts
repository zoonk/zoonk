import { type InstrumentId } from "@zoonk/core/library/instruments/play-contract";
import { getActivityAudioContext } from "./activity-audio";

/** What the sample library calls each instrument. */
const SOUNDFONTS = {
  accordion: "accordion",
  altoSax: "alto_sax",
  bassGuitar: "electric_bass_finger",
  bassoon: "bassoon",
  cello: "cello",
  clarinet: "clarinet",
  doubleBass: "contrabass",
  flute: "flute",
  frenchHorn: "french_horn",
  guitar: "acoustic_guitar_steel",
  mandolin: "acoustic_guitar_steel",
  oboe: "oboe",
  piccolo: "piccolo",
  sopranoSax: "soprano_sax",
  tenorSax: "tenor_sax",
  trombone: "trombone",
  trumpet: "trumpet",
  tuba: "tuba",
  ukulele: "acoustic_guitar_nylon",
  viola: "viola",
  violin: "violin",
  voice: "choir_aahs",
} as const satisfies Record<Exclude<InstrumentId, "piano">, string>;

export type InstrumentName = keyof typeof SOUNDFONTS | "piano";

export type Voice = {
  start: (note: { duration?: number; note: number; stopId: string; time?: number }) => unknown;
  stop: (target: { stopId: string }) => void;
};

const PIANO_VELOCITY = 76;
const PIANO_LOWEST = 36;
const PIANO_HIGHEST = 96;

const PIANO_NOTES = Array.from(
  { length: PIANO_HIGHEST - PIANO_LOWEST + 1 },
  (_, index) => PIANO_LOWEST + index,
);

const loads = new Map<InstrumentName, Promise<Voice>>();

async function loadVoice(name: InstrumentName): Promise<Voice> {
  const { Soundfont: soundfont, SplendidGrandPiano: splendidGrandPiano } = await import("smplr");
  const context = getActivityAudioContext();

  const instrument =
    name === "piano"
      ? splendidGrandPiano(context, {
          notesToLoad: { notes: PIANO_NOTES, velocityRange: [PIANO_VELOCITY, PIANO_VELOCITY] },
          velocity: PIANO_VELOCITY,
        })
      : soundfont(context, { instrument: SOUNDFONTS[name], kit: "FluidR3_GM" });

  await instrument.ready;
  return instrument;
}

export function getVoice(name: InstrumentName): Promise<Voice> {
  const existing = loads.get(name);

  if (existing) {
    return existing;
  }

  const load = loadVoice(name);
  loads.set(name, load);

  load.catch(() => loads.delete(name));

  return load;
}
