import { describe, expect, it } from "vitest";
import { makePiece } from "./_test-utils/make-piece";
import { MAX_PIECE_BYTES, measurePiece } from "./piece-of-voice";

describe(measurePiece, () => {
  it("times only what's between the first sound and the last, a whisper as well as a shout", () => {
    for (const loudness of [0.6, 0.01]) {
      const bytes = makePiece({ loudness, quietAfterMs: 700, quietBeforeMs: 500, soundMs: 1000 });

      expect(measurePiece(bytes)).toStrictEqual({ ms: 2200, quietEndMs: 700, quietStartMs: 500 });
    }
  });

  it("hears nothing in silence", () => {
    const bytes = makePiece({ loudness: 0, quietAfterMs: 0, quietBeforeMs: 0, soundMs: 800 });

    expect(measurePiece(bytes)).toStrictEqual({ ms: 800, quietEndMs: 800, quietStartMs: 800 });
  });

  it("takes nothing that isn't a short recording of ours", () => {
    const stereo = makePiece({ soundMs: 500 });
    stereo[22] = 2;

    expect(measurePiece(new Uint8Array())).toBeNull();
    expect(measurePiece(new TextEncoder().encode("x".repeat(200)))).toBeNull();
    expect(measurePiece(stereo)).toBeNull();
    expect(measurePiece(new Uint8Array(MAX_PIECE_BYTES + 1))).toBeNull();
  });
});
