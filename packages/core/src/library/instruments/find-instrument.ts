import { type Instrument } from "./contract";
import { type InstrumentId } from "./play-contract";
import { bowedInstruments } from "./rows/bowed";
import { brassInstruments } from "./rows/brass";
import { frettedInstruments } from "./rows/frets";
import { keyedInstruments } from "./rows/keys";
import { voiceInstruments } from "./rows/voice";
import { woodwindInstruments } from "./rows/woodwind";

/** The instruments with a row. One without can't be published. */
export const instruments: readonly Instrument[] = [
  ...bowedInstruments,
  ...brassInstruments,
  ...frettedInstruments,
  ...keyedInstruments,
  ...voiceInstruments,
  ...woodwindInstruments,
];

const byId = new Map(instruments.map((instrument) => [instrument.id, instrument]));

export function findInstrument(id: InstrumentId): Instrument | null {
  return byId.get(id) ?? null;
}
