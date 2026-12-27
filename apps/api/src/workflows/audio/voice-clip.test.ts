import { del, put } from "@vercel/blob";
import { checkClipEnding } from "@zoonk/ai/tasks/audio/check-clip-ending";
import { checkClipReading } from "@zoonk/ai/tasks/audio/check-clip-reading";
import { matchClipReading } from "@zoonk/ai/tasks/audio/match-clip-reading";
import { voiceClipWithModel } from "@zoonk/ai/tasks/audio/voice-clip-with-model";
import { checkWordPronunciation } from "@zoonk/ai/tasks/language/check-word-pronunciation";
import { writeWordIpa } from "@zoonk/ai/tasks/language/word-ipa";
import { taskResult } from "@zoonk/testing/task-result";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { serveStoredFiles } from "../_test-utils/stored-files";
import { voiceClip } from "./voice-clip";

vi.mock("@zoonk/ai/tasks/audio/check-clip-reading", () => ({ checkClipReading: vi.fn() }));
vi.mock("@zoonk/ai/tasks/audio/match-clip-reading", () => ({ matchClipReading: vi.fn() }));

vi.mock("@zoonk/ai/tasks/language/word-ipa", () => ({ writeWordIpa: vi.fn() }));

vi.mock("@zoonk/ai/tasks/language/check-word-pronunciation", () => ({
  checkWordPronunciation: vi.fn(),
}));

const FLASH = "google/gemini-3.8-flash-tts";
const FLASH_LITE = "google/gemini-3.8-flash-lite-tts";
const MAI_VOICE = "microsoft/mai-voice-2.1-flash";

const openPhrase = {
  destination: { kind: "library", orgSlug: "ai" },
  language: "it",
  text: "vivo in",
} as const;

const lookAlike = {
  destination: { kind: "library", orgSlug: "ai" },
  language: "de",
  text: "Name",
} as const;

const updateReading = {
  ipa: "ˈʌpdeɪt",
  learnerLanguage: "pt",
  romanization: null,
  translation: "a atualização",
};

function voiced(model: string) {
  return {
    clip: {
      audio: new Uint8Array([1, 2, 3]),
      durationMs: 900,
      format: "mp3" as const,
      provenance: taskResult(null, { model }).provenance,
    },
    status: "voiced" as const,
  };
}

function rejected(model: string) {
  return { reason: `${model} returned oversized audio`, status: "rejected" as const };
}

function endings(...heard: ("none" | "sound" | "speech")[]) {
  for (const added of heard) {
    vi.mocked(checkClipEnding).mockResolvedValueOnce(taskResult({ added, heard: "vivo in" }));
  }
}

function listens(...soundsNative: boolean[]) {
  for (const native of soundsNative) {
    vi.mocked(checkWordPronunciation).mockResolvedValueOnce(
      taskResult({
        heard: "naːmə",
        pronunciation: native ? "native" : "english",
        soundsNative: native,
      }),
    );
  }
}

function endingsByDefault(added: "none" | "sound" | "speech") {
  vi.mocked(checkClipEnding).mockResolvedValue(taskResult({ added, heard: "vivo in" }));
}

function listensByDefault(native: boolean) {
  vi.mocked(checkWordPronunciation).mockResolvedValue(
    taskResult({
      heard: "naːmə",
      pronunciation: native ? "native" : "english",
      soundsNative: native,
    }),
  );
}

function voicedModels() {
  return vi.mocked(voiceClipWithModel).mock.calls.map(([input]) => input.model);
}

const uploaded: { url: string }[] = [];

describe(voiceClip, () => {
  beforeEach(() => {
    uploaded.length = 0;

    vi.mocked(put).mockImplementation(async (pathname) => {
      const url = `https://blob.test/${uploaded.length + 1}-${pathname}`;
      uploaded.push({ url });

      return {
        contentDisposition: "inline",
        contentType: "",
        downloadUrl: url,
        etag: "",
        pathname,
        url,
      };
    });

    serveStoredFiles();

    vi.mocked(voiceClipWithModel).mockImplementation(async ({ model }) => voiced(model));

    vi.mocked(writeWordIpa).mockResolvedValue(taskResult({ englishIpa: "neɪm", ipa: "ˈnaːmə" }));

    endingsByDefault("none");
    listensByDefault(true);
  });

  it("discards the other native reading of a homograph before keeping the intended one", async () => {
    const reading = {
      ipa: "lɛd",
      learnerLanguage: "pt",
      romanization: null,
      translation: "chumbo",
    };

    vi.mocked(checkClipReading)
      .mockResolvedValueOnce(taskResult({ heard: "liːd", reading: "right" }))
      .mockResolvedValueOnce(taskResult({ heard: "lɛd", reading: "right" }));

    vi.mocked(matchClipReading).mockImplementation(async ({ heard, reading: wanted }) =>
      taskResult({ matches: heard === wanted.ipa }),
    );

    const result = await voiceClip({ ...openPhrase, language: "en", reading, text: "lead" });

    expect(result).toMatchObject({ candidate: { url: uploaded[1]?.url }, status: "voiced" });
    expect(del).toHaveBeenCalledExactlyOnceWith(uploaded[0]?.url);

    expect(vi.mocked(voiceClipWithModel).mock.calls.map(([input]) => input)).toMatchObject([
      { reading, readingClearly: false },
      { reading, readingClearly: true },
    ]);
  });

  it("keeps a rarer reading the listener called wrong, never telling it which one was wanted", async () => {
    vi.mocked(checkClipReading).mockResolvedValue(
      taskResult({ heard: "xaʊ˥˩", reading: "otherSounds" }),
    );

    vi.mocked(matchClipReading).mockResolvedValue(taskResult({ matches: true }));

    const reading = { learnerLanguage: "pt", romanization: "hào", translation: "gostar de" };
    const result = await voiceClip({ ...openPhrase, language: "zh", reading, text: "好" });

    expect(result).toMatchObject({ passed: true, status: "voiced" });
    expect(voiceClipWithModel).toHaveBeenCalledOnce();

    // Told the wanted stress, the listener reports the other one, which left "overhead" silent.
    expect(JSON.stringify(vi.mocked(checkClipReading).mock.calls)).not.toContain("hào");
  });

  it("leaves the reading unvoiced when every clip says another meaning", async () => {
    vi.mocked(checkClipReading).mockResolvedValue(
      taskResult({ heard: "ʌpˈdeɪt", reading: "right" }),
    );

    vi.mocked(matchClipReading).mockResolvedValue(taskResult({ matches: false }));

    await expect(
      voiceClip({ ...openPhrase, language: "en", reading: updateReading, text: "update" }),
    ).resolves.toStrictEqual({ status: "unvoiceable" });

    expect(uploaded.length).toBeGreaterThan(0);

    expect(vi.mocked(del).mock.calls.map(([url]) => url)).toStrictEqual(
      uploaded.map(({ url }) => url),
    );
  });

  it("asks for a reading the other way after a clip that couldn't be used", async () => {
    vi.mocked(voiceClipWithModel).mockImplementation(async ({ model }) => rejected(model));

    await voiceClip({ ...openPhrase, language: "en", reading: updateReading, text: "update" });

    expect(
      vi.mocked(voiceClipWithModel).mock.calls.map(([input]) => input.readingClearly),
    ).toStrictEqual([false, true, false, true]);
  });

  it("leaves a reading owed when the only reachable voice gets just the spelling", async () => {
    vi.mocked(voiceClipWithModel).mockImplementation(async ({ model }) =>
      model === MAI_VOICE ? voiced(model) : { reason: "Unavailable", status: "unavailable" },
    );

    await expect(
      voiceClip({ ...openPhrase, language: "en", reading: updateReading, text: "update" }),
    ).rejects.toThrow("No voice could be reached");

    expect(put).not.toHaveBeenCalled();
  });

  it("gives up after each model's unusable clip once, never paying for its checks", async () => {
    vi.mocked(voiceClipWithModel).mockImplementation(async ({ model }) => rejected(model));

    await expect(voiceClip(openPhrase)).resolves.toStrictEqual({ status: "unvoiceable" });

    expect(voicedModels()).toStrictEqual([FLASH, FLASH_LITE, MAI_VOICE]);
    expect(checkClipEnding).not.toHaveBeenCalled();
    expect(put).not.toHaveBeenCalled();
  });

  it("throws, leaving the text for a later run, when no voice could be reached", async () => {
    vi.mocked(voiceClipWithModel).mockResolvedValue({
      reason: "Gateway down",
      status: "unavailable",
    });

    await expect(voiceClip(openPhrase)).rejects.toThrow("No voice could be reached");
    expect(voicedModels()).toStrictEqual([FLASH, FLASH_LITE, MAI_VOICE]);
  });

  it("voices an open phrase again when its clip says more than the text, deleting the first", async () => {
    endings("speech", "none");

    const result = await voiceClip(openPhrase);
    const [first, second] = uploaded;

    expect(result).toStrictEqual({
      candidate: expect.objectContaining({ url: second?.url }),
      passed: true,
      status: "voiced",
    });

    expect(voicedModels()).toStrictEqual([FLASH, FLASH_LITE]);
    expect(del).toHaveBeenCalledExactlyOnceWith(first?.url);
  });

  it("keeps the first clip when every model adds to it, deleting the rest", async () => {
    endings("sound", "speech", "sound");

    const result = await voiceClip(openPhrase);
    const [first, ...others] = uploaded;

    expect(result).toStrictEqual({
      candidate: expect.objectContaining({ url: first?.url }),
      passed: false,
      status: "voiced",
    });

    expect(vi.mocked(del).mock.calls.flat()).toStrictEqual(others.map(({ url }) => url));
  });

  it("keeps the first added clip over a later one that was unusable or misread", async () => {
    vi.mocked(voiceClipWithModel)
      .mockImplementationOnce(async ({ model }) => voiced(model))
      .mockImplementationOnce(async ({ model }) => rejected(model));

    endings("speech", "speech");

    const result = await voiceClip(openPhrase);

    expect(result).toMatchObject({ passed: false, status: "voiced" });
    expect(voicedModels()).toStrictEqual([FLASH, FLASH_LITE, MAI_VOICE]);
  });

  it("voices a look-alike word again when one listen heard it the English way", async () => {
    listens(true, false, true, true);

    const result = await voiceClip(lookAlike);

    expect(result).toMatchObject({ passed: true, status: "voiced" });
    expect(voicedModels()).toStrictEqual([FLASH, FLASH]);
    expect(writeWordIpa).toHaveBeenCalledOnce();
    expect(checkWordPronunciation).toHaveBeenCalledTimes(4);
  });

  it("keeps the vetoed look-alike clip heard the English way least, then the one saying only its word", async () => {
    listens(false, false, true, false, true, false);
    endings("none", "speech", "none");

    const result = await voiceClip(lookAlike);
    const [first, second, third] = uploaded;

    expect(result).toStrictEqual({
      candidate: expect.objectContaining({ url: third?.url }),
      passed: false,
      status: "voiced",
    });

    expect(vi.mocked(del).mock.calls.flat()).toStrictEqual([first?.url, second?.url]);
  });

  it("still voices a word whose IPA couldn't be written", async () => {
    vi.mocked(writeWordIpa).mockRejectedValue(new Error("IPA unavailable"));

    await expect(voiceClip(lookAlike)).resolves.toMatchObject({ status: "voiced" });
    expect(checkWordPronunciation).not.toHaveBeenCalled();
  });

  it("throws when a clip that must be heard first can't be, deleting it", async () => {
    vi.mocked(checkClipEnding).mockRejectedValue(new Error("Gemini unavailable"));

    await expect(voiceClip({ ...openPhrase, strictEnding: true })).rejects.toThrow(
      "Gemini unavailable",
    );

    expect(del).toHaveBeenCalledExactlyOnceWith(uploaded[0]?.url);
  });

  it("leaves a clip that must end cleanly owed when a voice that might have done it couldn't be reached", async () => {
    vi.mocked(voiceClipWithModel)
      .mockImplementationOnce(async ({ model }) => voiced(model))
      .mockResolvedValue({ reason: "Gateway down", status: "unavailable" });

    endings("speech");

    await expect(voiceClip({ ...openPhrase, strictEnding: true })).rejects.toThrow(
      "No voice could be reached",
    );

    expect(del).toHaveBeenCalledExactlyOnceWith(uploaded[0]?.url);
  });

  it("puts its run and who pays on every call it makes, kept or not", async () => {
    listens(false, true, true, true);
    endings("none", "none");

    await voiceClip({ ...lookAlike, analytics: { distinctId: "learner-1", holdId: "hold-1" } });

    const traced = [
      ...vi.mocked(writeWordIpa).mock.calls.map(([input]) => input.analytics),
      ...vi.mocked(voiceClipWithModel).mock.calls.map(([input]) => input.analytics),
      ...vi.mocked(checkWordPronunciation).mock.calls.map(([input]) => input.analytics),
      ...vi.mocked(checkClipEnding).mock.calls.map(([input]) => input.analytics),
    ];

    expect(traced).toHaveLength(1 + 2 + 4 + 2);

    for (const analytics of traced) {
      expect(analytics).toStrictEqual({
        contentScope: "shared",
        distinctId: "learner-1",
        holdId: "hold-1",
        traceId: "test-run-id",
      });
    }
  });
});
