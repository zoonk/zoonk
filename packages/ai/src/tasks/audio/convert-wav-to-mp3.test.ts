import { describe, expect, it } from "vitest";
import { createWavAudio } from "./_test-utils/wav-fixture";
import { decodeSpeechWav, encodeMp3 } from "./convert-wav-to-mp3";

const model = "google/gemini-3.8-flash-tts";

describe(encodeMp3, () => {
  it("encodes audible WAV into a smaller MP3 and says how long it plays", async () => {
    const wavAudio = createWavAudio({ amplitude: 1000, durationSeconds: 1 });
    const decoded = decodeSpeechWav({ audio: wavAudio, maxSeconds: 18, model });
    const { audio: mp3Audio, durationSeconds } = await encodeMp3(decoded);

    expect(mp3Audio.byteLength).toBeLessThan(wavAudio.byteLength);
    expect(mp3Audio[0]).toBe(255);
    expect(mp3Audio[1]).toBeGreaterThanOrEqual(224);
    expect(durationSeconds).toBe(1);
  });
});

describe(decodeSpeechWav, () => {
  it("rejects silent WAV before encoding", () => {
    const wavAudio = createWavAudio({ amplitude: 0, durationSeconds: 1 });

    expect(() => decodeSpeechWav({ audio: wavAudio, maxSeconds: 18, model })).toThrow(
      "returned silent audio",
    );
  });

  it("rejects malformed WAV", () => {
    expect(() =>
      decodeSpeechWav({ audio: new Uint8Array([1, 2, 3]), maxSeconds: 18, model }),
    ).toThrow("returned invalid WAV audio");
  });
});
