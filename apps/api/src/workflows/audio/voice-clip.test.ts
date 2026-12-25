import { del, put } from "@vercel/blob";
import { checkClipEnding } from "@zoonk/ai/tasks/audio/check-clip-ending";
import { checkClipReading } from "@zoonk/ai/tasks/audio/check-clip-reading";
import { voiceClipWithModel } from "@zoonk/ai/tasks/audio/voice-clip-with-model";
import { checkWordPronunciation } from "@zoonk/ai/tasks/language/check-word-pronunciation";
import { writeWordIpa } from "@zoonk/ai/tasks/language/word-ipa";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { serveStoredFiles } from "../_test-utils/stored-files";
import { voiceClip } from "./voice-clip";

vi.mock("@zoonk/ai/tasks/audio/check-clip-reading", () => ({ checkClipReading: vi.fn() }));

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

function voiced(model: string) {
  return {
    clip: {
      audio: new Uint8Array([1, 2, 3]),
      durationMs: 900,
      format: "mp3" as const,
      provenance: {
        generatedAt: new Date().toISOString(),
        latencyMs: 1,
        model,
        promptVersion: "test",
        provider: "google",
        requestedModel: FLASH,
        runId: crypto.randomUUID(),
        usage: {},
      },
    },
    status: "voiced" as const,
  };
}

function rejected(model: string) {
  return { reason: `${model} returned oversized audio`, status: "rejected" as const };
}

function endings(...heard: ("none" | "sound" | "speech")[]) {
  for (const added of heard) {
    vi.mocked(checkClipEnding).mockResolvedValueOnce({
      data: { added, heard: "vivo in" },
      provenance: {} as never,
      systemPrompt: "",
      usage: {} as never,
      userPrompt: "",
    });
  }
}

function listens(...soundsNative: boolean[]) {
  for (const native of soundsNative) {
    vi.mocked(checkWordPronunciation).mockResolvedValueOnce({
      data: { heard: "naːmə", pronunciation: native ? "native" : "english", soundsNative: native },
    } as never);
  }
}

function endingsByDefault(added: "none" | "sound" | "speech") {
  vi.mocked(checkClipEnding).mockResolvedValue({ data: { added, heard: "vivo in" } } as never);
}

function listensByDefault(native: boolean) {
  vi.mocked(checkWordPronunciation).mockResolvedValue({
    data: { heard: "naːmə", pronunciation: native ? "native" : "english", soundsNative: native },
  } as never);
}

function voicedModels() {
  return vi.mocked(voiceClipWithModel).mock.calls.map(([input]) => input.model);
}

const uploaded: { url: string }[] = [];

function uploads() {
  return uploaded;
}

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

    vi.mocked(writeWordIpa).mockResolvedValue({
      data: { englishIpa: "neɪm", ipa: "ˈnaːmə" },
    } as never);

    endingsByDefault("none");
    listensByDefault(true);
  });

  it("discards the other native reading of a homograph before keeping the intended one", async () => {
    const reading = {
      learnerLanguage: "pt",
      pronunciation: "léd",
      romanization: null,
      translation: "chumbo",
    };

    vi.mocked(checkClipReading)
      .mockResolvedValueOnce({ data: { heard: "liːd", reading: "otherSounds" } } as never)
      .mockResolvedValueOnce({ data: { heard: "lɛd", reading: "right" } } as never);

    const result = await voiceClip({ ...openPhrase, language: "en", reading, text: "lead" });

    expect(result).toMatchObject({ candidate: { url: uploads()[1]?.url }, status: "voiced" });
    expect(del).toHaveBeenCalledExactlyOnceWith(uploads()[0]?.url);
    expect(vi.mocked(voiceClipWithModel).mock.calls[0]?.[0].reading).toStrictEqual(reading);
    expect(vi.mocked(checkClipReading).mock.calls[0]?.[0].reading).toStrictEqual(reading);
  });

  it("leaves the reading unvoiced when every clip says another meaning", async () => {
    const reading = {
      ipa: "ˈʌpdeɪt",
      learnerLanguage: "pt",
      pronunciation: "ÂP-deit",
      romanization: null,
      translation: "a atualização",
    };

    vi.mocked(checkClipReading).mockResolvedValue({
      data: { heard: "ʌpˈdeɪt", reading: "otherSounds" },
    } as never);

    await expect(
      voiceClip({ ...openPhrase, language: "en", reading, text: "update" }),
    ).resolves.toStrictEqual({ status: "unvoiceable" });

    expect(uploads().length).toBeGreaterThan(0);

    expect(vi.mocked(del).mock.calls.map(([url]) => url)).toStrictEqual(
      uploads().map(({ url }) => url),
    );
  });

  it("leaves a reading owed when the only reachable voice gets just the spelling", async () => {
    const reading = {
      ipa: "ˈʌpdeɪt",
      learnerLanguage: "pt",
      pronunciation: "ÂP-deit",
      romanization: null,
      translation: "a atualização",
    };

    vi.mocked(voiceClipWithModel).mockImplementation(async ({ model }) =>
      model === MAI_VOICE ? voiced(model) : { reason: "Unavailable", status: "unavailable" },
    );

    await expect(
      voiceClip({ ...openPhrase, language: "en", reading, text: "update" }),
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
    const [first, second] = uploads();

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
    const [first, ...others] = uploads();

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
    const [first, second, third] = uploads();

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

    expect(del).toHaveBeenCalledExactlyOnceWith(uploads()[0]?.url);
  });

  it("leaves a clip that must end cleanly owed when a voice that might have done it couldn't be reached", async () => {
    vi.mocked(voiceClipWithModel)
      .mockImplementationOnce(async ({ model }) => voiced(model))
      .mockResolvedValue({ reason: "Gateway down", status: "unavailable" });

    endings("speech");

    await expect(voiceClip({ ...openPhrase, strictEnding: true })).rejects.toThrow(
      "No voice could be reached",
    );

    expect(del).toHaveBeenCalledExactlyOnceWith(uploads()[0]?.url);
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
