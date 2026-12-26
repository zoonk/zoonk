export type GrayImage = { data: Uint8Array; height: number; width: number };

/** A canvas's ImageData, or anything with four bytes a pixel. */
type ColorImage = { data: Uint8Array | Uint8ClampedArray; height: number; width: number };

export function toGray({ data, height, width }: ColorImage): GrayImage {
  const gray = new Uint8Array(width * height);

  for (let i = 0, j = 0; i < gray.length; i++, j += 4) {
    gray[i] = (data[j]! * 77 + data[j + 1]! * 150 + data[j + 2]! * 29) >> 8;
  }

  return { data: gray, height, width };
}
