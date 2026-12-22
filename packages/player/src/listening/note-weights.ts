import weights from "./note-weights.json";

export type Layer = { bias: Float64Array; kernel: Float64Array };

function decode({ scale, values }: { scale: number; values: string }): Float64Array {
  const signed = Int8Array.from(atob(values), (character) => character.codePointAt(0) ?? 0);
  return Float64Array.from(signed, (value) => value * scale);
}

function layer(stored: { bias: number[]; scale: number; values: string }): Layer {
  return { bias: Float64Array.from(stored.bias), kernel: decode(stored) };
}

export const NOTE_WEIGHTS = {
  blend: layer(weights.blend),
  neighbors: layer(weights.neighbors),
  overtones: layer(weights.overtones),
};
