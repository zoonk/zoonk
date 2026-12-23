import { readFileSync } from "node:fs";

const WAV = { dataOffset: 44, fullScale: 32_768, rateOffset: 24, sampleBytes: 2 };

/** One of the recorded sounds every port of the listener is tested on. */
export function readListeningFixture(name: string): { sampleRate: number; samples: Float32Array } {
  const file = readFileSync(new URL(`../listening/fixtures/${name}.wav`, import.meta.url));
  const count = (file.length - WAV.dataOffset) / WAV.sampleBytes;

  const samples = Float32Array.from(
    { length: count },
    (_, i) => file.readInt16LE(WAV.dataOffset + i * WAV.sampleBytes) / WAV.fullScale,
  );

  return { sampleRate: file.readUInt32LE(WAV.rateOffset), samples };
}
