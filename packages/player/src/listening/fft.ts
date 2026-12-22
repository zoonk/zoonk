export type Fft = {
  /** Transforms in place. */
  forward: (re: Float64Array, im: Float64Array) => void;
  size: number;
};

function bitReversed(size: number): Uint32Array {
  const reversed = new Uint32Array(size);

  for (let i = 1; i < size; i += 1) {
    reversed[i] = Math.floor((reversed[Math.floor(i / 2)] ?? 0) / 2) + (i % 2 === 1 ? size / 2 : 0);
  }

  return reversed;
}

function swapToBitReversed(values: Float64Array, order: Uint32Array) {
  for (let i = 0; i < order.length; i += 1) {
    const other = order[i] ?? 0;

    if (other > i) {
      const held = values[i] ?? 0;
      values[i] = values[other] ?? 0;
      values[other] = held;
    }
  }
}

/** Radix-2, with `size` a power of two. */
export function createFft(size: number): Fft {
  const order = bitReversed(size);
  const cos = Float64Array.from({ length: size / 2 }, (_, i) => Math.cos((2 * Math.PI * i) / size));
  const sin = Float64Array.from({ length: size / 2 }, (_, i) => Math.sin((2 * Math.PI * i) / size));

  function forward(re: Float64Array, im: Float64Array) {
    swapToBitReversed(re, order);
    swapToBitReversed(im, order);

    for (let half = 1; half < size; half *= 2) {
      const step = size / (half * 2);

      for (let start = 0; start < size; start += half * 2) {
        for (let i = 0; i < half; i += 1) {
          const wr = cos[i * step] ?? 0;
          const wi = -(sin[i * step] ?? 0);
          const low = start + i;
          const high = low + half;
          const hr = re[high] ?? 0;
          const hi = im[high] ?? 0;
          const tr = hr * wr - hi * wi;
          const ti = hr * wi + hi * wr;
          const lr = re[low] ?? 0;
          const li = im[low] ?? 0;
          re[high] = lr - tr;
          im[high] = li - ti;
          re[low] = lr + tr;
          im[low] = li + ti;
        }
      }
    }
  }

  return { forward, size };
}
