import { createFft } from "./fft";
import { FRAME, ONSET } from "./listening-constants";

function bandEdges(sampleRate: number): number[] {
  const ratio = ONSET.highestHz / ONSET.lowestHz;

  return Array.from({ length: ONSET.bands + 1 }, (_, band) => {
    const hz = ONSET.lowestHz * ratio ** (band / ONSET.bands);
    return Math.round((hz * FRAME.onsetWindow) / sampleRate);
  });
}

/** Finds where a sound starts: many bands getting louder at once, against how much they usually move. */
export function createOnsetDetector(sampleRate: number) {
  const size = FRAME.onsetWindow;
  const fft = createFft(size);
  const re = new Float64Array(size);
  const im = new Float64Array(size);
  const edges = bandEdges(sampleRate);
  const past: Float64Array[] = [];
  const rises: number[] = [];
  const minGap = Math.ceil((ONSET.minGapSeconds * sampleRate) / FRAME.hop);
  let sinceOnset = minGap;

  function readBands(window: Float64Array): Float64Array {
    im.fill(0);

    for (let i = 0; i < size; i += 1) {
      re[i] = ((window[i] ?? 0) * (1 - Math.cos((2 * Math.PI * i) / size))) / 2;
    }

    fft.forward(re, im);

    return Float64Array.from({ length: ONSET.bands }, (_, band) => {
      const from = edges[band] ?? 0;
      const to = Math.max(from + 1, edges[band + 1] ?? 0);
      let sum = 0;

      for (let i = from; i < to; i += 1) {
        sum += Math.hypot(re[i] ?? 0, im[i] ?? 0);
      }

      return Math.log1p((ONSET.loudness * sum) / (to - from));
    });
  }

  function riseOf(bands: Float64Array): number {
    const before = past.at(-ONSET.lag);

    if (!before) {
      return 0;
    }

    let sum = 0;

    for (let band = 0; band < ONSET.bands; band += 1) {
      sum += Math.max(0, (bands[band] ?? 0) - (before[band] ?? 0));
    }

    return sum / ONSET.bands;
  }

  /**
   * Called once per hop with the newest samples. True one hop after the rise peaks. A rise too quiet
   * to be playing, such as a hand brushing the strings, doesn't hide the strum right behind it.
   */
  return ({ isPlaying, window }: { isPlaying: boolean; window: Float64Array }): boolean => {
    const bands = readBands(window);
    const rise = riseOf(bands);
    past.push(bands);
    rises.push(rise);
    sinceOnset += 1;

    if (rises.length > ONSET.meanFrames) {
      rises.shift();
      past.shift();
    }

    const [peak = 0, earlier = 0] = rises.toReversed().slice(1);
    const mean = rises.reduce((sum, value) => sum + value, 0) / rises.length;
    const isPeak = peak >= earlier && peak > rise;

    const starts =
      isPlaying && isPeak && peak > ONSET.threshold + mean * ONSET.overMean && sinceOnset >= minGap;

    if (starts) {
      sinceOnset = 0;
    }

    return starts;
  };
}
