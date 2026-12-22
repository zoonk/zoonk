import { type Instrument, type MethodLesson } from "../contract";
import { findInstrument } from "../find-instrument";
import { type InstrumentId } from "../play-contract";
import { buildMethod } from "./build-method";
import { chordsInTime, firstChords, moreChords } from "./chord-lessons";
import { leapsAndTunes, moreNotes, notesInTime } from "./note-lessons";
import { firstSounds, firstTune } from "./start-lessons";
import { wholeSongs, wholeTunes } from "./whole-tune-lessons";
import { partWriter } from "./write-parts";

function lessonsOf(instrument: Instrument): MethodLesson[] {
  const write = partWriter(instrument);

  const start = {
    firstSounds: firstSounds(instrument, write),
    firstTune: firstTune(instrument, write),
  };

  if ("chords" in instrument && instrument.chords.length > 0) {
    return buildMethod({
      ...start,
      inTime: chordsInTime(write),
      more: moreChords(instrument, write),
      twoThings: firstChords(instrument, write),
      wholePiece: wholeSongs(write),
    });
  }

  return buildMethod({
    ...start,
    inTime: notesInTime(write),
    more: moreNotes(instrument, write),
    twoThings: leapsAndTunes(instrument, write),
    wholePiece: wholeTunes(instrument, write),
  });
}

/** An instrument's whole path in order: six chapters of four lessons. Empty when it has no row. */
export function methodOf(id: InstrumentId): readonly MethodLesson[] {
  const instrument = findInstrument(id);
  return instrument ? lessonsOf(instrument) : [];
}
