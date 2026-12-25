import { voiceClipWithModel } from "@zoonk/ai/tasks/audio/voice-clip-with-model";
import { listSilentAudio } from "@zoonk/core/library/language/silent-audio";
import { db, foundRow } from "@zoonk/db";
import { organizationFixture } from "@zoonk/testing/fixtures/orgs";
import { wordFixture } from "@zoonk/testing/fixtures/words";
import { describe, expect, it, vi } from "vitest";
import { sleep } from "workflow";
import { getRun } from "workflow/api";
import { storeBlobUploads } from "../../../../../packages/core/src/_test-utils/blob-uploads";
import { voicedClip } from "../../../../../packages/core/src/audio/_test-utils/clip-voice";
import { mockHookConflict } from "../../../mocks/workflow";
import { silentAudioWorkflow } from "./silent-audio-workflow";

describe(silentAudioWorkflow, () => {
  it("voices the words it can and counts a run against a word no voice could make a clip for", async () => {
    const organization = await organizationFixture();

    const [failing, voicedWord] = await Promise.all([
      wordFixture({ organizationId: organization.id, targetLanguage: "fr", word: "zzz." }),
      wordFixture({ organizationId: organization.id, targetLanguage: "fr", word: "Bonjour." }),
    ]);

    storeBlobUploads();

    vi.mocked(voiceClipWithModel).mockImplementation(async ({ model, text }) =>
      text === "zzz."
        ? { reason: `${model} returned silent audio`, status: "rejected" }
        : voicedClip(),
    );

    const ids = new Set([failing.id, voicedWord.id]);
    const silent = await listSilentAudio();
    const items = silent.filter((row) => ids.has(row.id));

    await expect(silentAudioWorkflow({ items })).resolves.toBe(1);

    const rows = await db.query.words.findMany({ where: { id: { in: [...ids] } } });

    expect(rows.find((row) => row.id === failing.id)).toMatchObject({
      audioFailures: 1,
      audioUrl: null,
    });

    expect(rows.find((row) => row.id === voicedWord.id)).toMatchObject({
      audioFailures: 0,
      audioUrl: expect.stringMatching(/^https:\/\/blob\.test\/.+-audio\//u),
    });
  });

  it("leaves a word for the next run, counting nothing, when no voice could be reached", async () => {
    const organization = await organizationFixture();
    const word = await wordFixture({ organizationId: organization.id, targetLanguage: "fr" });

    vi.mocked(voiceClipWithModel).mockResolvedValue({
      reason: "Gateway down",
      status: "unavailable",
    });

    const silent = await listSilentAudio();
    const items = silent.filter((row) => row.id === word.id);

    await expect(silentAudioWorkflow({ items })).resolves.toBe(0);

    await expect(
      db.query.words.findFirst({ where: { id: word.id } }).then(foundRow),
    ).resolves.toMatchObject({ audioFailures: 0, audioUrl: null });
  });

  it("leaves a word another run is voicing to that run, paying nothing for it", async () => {
    const organization = await organizationFixture();
    const word = await wordFixture({ organizationId: organization.id, targetLanguage: "fr" });
    const silent = await listSilentAudio();
    const item = silent.find((row) => row.id === word.id);

    mockHookConflict(
      { returnValue: Promise.resolve(null), runId: "other-run" },
      { tokens: /^voice-silent-audio:/u },
    );

    vi.mocked(getRun).mockReturnValue({
      cancel: vi.fn(),
      exists: Promise.resolve(true),
      status: Promise.resolve("running"),
    } as unknown as ReturnType<typeof getRun>);

    await expect(silentAudioWorkflow({ items: item ? [item] : [] })).resolves.toBe(0);

    expect(voiceClipWithModel).not.toHaveBeenCalled();
    expect(sleep).not.toHaveBeenCalled();

    await expect(
      db.query.words.findFirst({ where: { id: word.id } }).then(foundRow),
    ).resolves.toMatchObject({ audioFailures: 0, audioUrl: null });
  });
});
