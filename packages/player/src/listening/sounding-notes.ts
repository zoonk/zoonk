import { SEMITONES, SPECTRUM } from "./listening-constants";
import { NOTE_WEIGHTS } from "./note-weights";

const NOTES = SPECTRUM.highestNote - SPECTRUM.lowestNote + 1;

/** The first kernel spans two octaves below a note, where what it could be an overtone of lies. */
const REACH_BELOW = 24;

function overtoneMatches(bins: Float64Array): Float64Array {
  const { bias, kernel } = NOTE_WEIGHTS.overtones;
  const channels = bias.length;
  const width = kernel.length / channels;
  const matches = new Float64Array(channels * NOTES);

  for (let channel = 0; channel < channels; channel += 1) {
    for (let note = 0; note < NOTES; note += 1) {
      const midi = SPECTRUM.lowestNote + note - REACH_BELOW - SPECTRUM.lowestMidi;
      const start = midi * SPECTRUM.binsPerSemitone;
      let sum = bias[channel] ?? 0;

      for (let i = Math.max(0, -start); i < width && start + i < bins.length; i += 1) {
        sum += (kernel[channel * width + i] ?? 0) * (bins[start + i] ?? 0);
      }

      matches[channel * NOTES + note] = Math.max(0, sum);
    }
  }

  return matches;
}

function neighborMatch({
  channel,
  matches,
  note,
}: {
  channel: number;
  matches: Float64Array;
  note: number;
}): number {
  const { bias, kernel } = NOTE_WEIGHTS.neighbors;
  const inputs = NOTE_WEIGHTS.overtones.bias.length;
  const width = kernel.length / bias.length / inputs;
  const start = note - (width - 1) / 2;
  let sum = bias[channel] ?? 0;

  for (let input = 0; input < inputs; input += 1) {
    const row = (channel * inputs + input) * width;

    for (let i = Math.max(0, -start); i < width && start + i < NOTES; i += 1) {
      sum += (kernel[row + i] ?? 0) * (matches[input * NOTES + start + i] ?? 0);
    }
  }

  return Math.max(0, sum);
}

/**
 * How sure we are that each of the 12 notes sounds in some octave, from 0 to 1. Two small layers of
 * weights, trained on recordings, tell a played note from the overtones of the ones below it.
 */
export function soundingNotes(bins: Float64Array): number[] {
  const matches = overtoneMatches(bins);
  const { bias, kernel } = NOTE_WEIGHTS.blend;
  const strongest = Array.from({ length: SEMITONES }, () => Number.NEGATIVE_INFINITY);

  for (let note = 0; note < NOTES; note += 1) {
    let sum = bias[0] ?? 0;

    for (let channel = 0; channel < kernel.length; channel += 1) {
      sum += (kernel[channel] ?? 0) * neighborMatch({ channel, matches, note });
    }

    const name = (SPECTRUM.lowestNote + note) % SEMITONES;
    strongest[name] = Math.max(strongest[name] ?? sum, sum);
  }

  return strongest.map((value) => 1 / (1 + Math.exp(-value)));
}
