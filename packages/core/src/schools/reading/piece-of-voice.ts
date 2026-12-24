import { MS_PER_SECOND } from "@zoonk/utils/date";

/** What a browser sends: one channel of 16-bit samples, which every microphone can be turned into. */
export const VOICE_RATE = 16_000;
const BYTES_A_SAMPLE = 2;
const HEADER_BYTES = 44;
const MONO = 1;
const PCM = 1;
const SAMPLE_BITS = 16;

/** Long enough for a slow sentence. Whoever reads on without a pause is cut at the quietest moment. */
const LONGEST_PIECE_SECONDS = 15;
export const MAX_PIECE_BYTES = HEADER_BYTES + LONGEST_PIECE_SECONDS * VOICE_RATE * BYTES_A_SAMPLE;

const FULL_SCALE = 32_768;
const RIFF_REST = 36;
const DATA_AT = 36;
const FORMAT_TAG_AT = 12;
const FORMAT_SIZE_AT = 16;
const BYTES_A_SECOND_AT = 28;
const BLOCK_AT = 32;
const SIZE_AT = 4;
const DATA_SIZE_AT = 40;
const WINDOW_MS = 50;
const WINDOW = (VOICE_RATE * WINDOW_MS) / MS_PER_SECOND;
/** Against the loudest moment of the same piece, so a whisper counts as much as a shout. */
const QUIET_SHARE = 0.12;

const RATE_AT = 24;
const BITS_AT = 34;
const CHANNELS_AT = 22;
const FORMAT_AT = 20;
const WAVE_AT = 8;
const TAG_BYTES = 4;

function readTag(view: DataView, at: number): string {
  return String.fromCodePoint(
    ...Array.from({ length: TAG_BYTES }, (_, index) => view.getUint8(at + index)),
  );
}

function writeTag({ at, tag, view }: { at: number; tag: string; view: DataView }): void {
  for (let index = 0; index < TAG_BYTES; index += 1) {
    view.setUint8(at + index, tag.codePointAt(index) ?? 0);
  }
}

/** Samples from -1 to 1 as the file a browser sends, which `measurePiece` reads back. */
export function writePiece(samples: Float32Array): Uint8Array<ArrayBuffer> {
  const bytes = samples.length * BYTES_A_SAMPLE;
  const view = new DataView(new ArrayBuffer(HEADER_BYTES + bytes));

  writeTag({ at: 0, tag: "RIFF", view });
  view.setUint32(SIZE_AT, RIFF_REST + bytes, true);
  writeTag({ at: WAVE_AT, tag: "WAVE", view });
  writeTag({ at: FORMAT_TAG_AT, tag: "fmt ", view });
  view.setUint32(FORMAT_SIZE_AT, SAMPLE_BITS, true);
  view.setUint16(FORMAT_AT, PCM, true);
  view.setUint16(CHANNELS_AT, MONO, true);
  view.setUint32(RATE_AT, VOICE_RATE, true);
  view.setUint32(BYTES_A_SECOND_AT, VOICE_RATE * BYTES_A_SAMPLE, true);
  view.setUint16(BLOCK_AT, BYTES_A_SAMPLE, true);
  view.setUint16(BITS_AT, SAMPLE_BITS, true);
  writeTag({ at: DATA_AT, tag: "data", view });
  view.setUint32(DATA_SIZE_AT, bytes, true);

  samples.forEach((sample, index) => {
    const whole = Math.max(-1, Math.min(1, sample)) * (FULL_SCALE - 1);
    view.setInt16(HEADER_BYTES + index * BYTES_A_SAMPLE, whole, true);
  });

  return new Uint8Array(view.buffer);
}

function isOurs(view: DataView): boolean {
  return (
    readTag(view, 0) === "RIFF" &&
    readTag(view, WAVE_AT) === "WAVE" &&
    view.getUint16(FORMAT_AT, true) === PCM &&
    view.getUint16(CHANNELS_AT, true) === MONO &&
    view.getUint32(RATE_AT, true) === VOICE_RATE &&
    view.getUint16(BITS_AT, true) === SAMPLE_BITS
  );
}

function measureWindows(view: DataView, samples: number): number[] {
  return Array.from({ length: Math.ceil(samples / WINDOW) }, (_, index) => {
    const from = index * WINDOW;
    const to = Math.min(samples, from + WINDOW);
    let sum = 0;

    for (let at = from; at < to; at += 1) {
      const sample = view.getInt16(HEADER_BYTES + at * BYTES_A_SAMPLE, true) / FULL_SCALE;
      sum += sample * sample;
    }

    return Math.sqrt(sum / (to - from));
  });
}

export type PieceOfVoice = {
  ms: number;
  /** Quiet before the first sound and after the last, which is nobody's reading time. */
  quietEndMs: number;
  quietStartMs: number;
};

/** How long a piece is, by its own samples and never by what the browser says. Null for anything else. */
export function measurePiece(bytes: Uint8Array): PieceOfVoice | null {
  if (bytes.byteLength <= HEADER_BYTES || bytes.byteLength > MAX_PIECE_BYTES) {
    return null;
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  if (!isOurs(view)) {
    return null;
  }

  const samples = Math.floor((bytes.byteLength - HEADER_BYTES) / BYTES_A_SAMPLE);
  const windows = measureWindows(view, samples);
  const loudest = windows.reduce((most, one) => Math.max(most, one), 0);
  const isSound = (level: number) => level > loudest * QUIET_SHARE;
  const first = windows.findIndex((level) => isSound(level));
  const last = windows.findLastIndex((level) => isSound(level));
  const ms = Math.round((samples / VOICE_RATE) * MS_PER_SECOND);

  return {
    ms,
    quietEndMs: last === -1 ? ms : Math.max(0, ms - (last + 1) * WINDOW_MS),
    quietStartMs: first === -1 ? ms : first * WINDOW_MS,
  };
}
