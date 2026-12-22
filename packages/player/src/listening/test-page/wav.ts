const HEADER_BYTES = 44;
const BYTES_PER_SAMPLE = 2;
const BITS_PER_SAMPLE = 16;

/** What a WAV header holds, in order: text as it is, numbers in four bytes, or two when short. */
type HeaderField = string | { isShort?: boolean; value: number };

function writeHeader(view: DataView, fields: readonly HeaderField[]) {
  fields.reduce<number>((offset, field) => {
    if (typeof field === "string") {
      new TextEncoder().encode(field).forEach((byte, index) => view.setUint8(offset + index, byte));

      return offset + field.length;
    }

    if (field.isShort) {
      view.setUint16(offset, field.value, true);
      return offset + Uint16Array.BYTES_PER_ELEMENT;
    }

    view.setUint32(offset, field.value, true);
    return offset + Uint32Array.BYTES_PER_ELEMENT;
  }, 0);
}

export function toWav({
  chunks,
  sampleRate,
}: {
  chunks: readonly Int16Array[];
  sampleRate: number;
}): Blob {
  const dataBytes = chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0);
  const header = new ArrayBuffer(HEADER_BYTES);

  writeHeader(new DataView(header), [
    "RIFF",
    { value: HEADER_BYTES - "RIFF----".length + dataBytes },
    "WAVEfmt ",
    { value: BITS_PER_SAMPLE },
    { isShort: true, value: 1 },
    { isShort: true, value: 1 },
    { value: sampleRate },
    { value: sampleRate * BYTES_PER_SAMPLE },
    { isShort: true, value: BYTES_PER_SAMPLE },
    { isShort: true, value: BITS_PER_SAMPLE },
    "data",
    { value: dataBytes },
  ]);

  return new Blob(
    [header, ...chunks.map((chunk) => Uint8Array.from(new Uint8Array(chunk.buffer)))],
    { type: "audio/wav" },
  );
}
