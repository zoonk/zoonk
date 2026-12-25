import { randomUUID } from "node:crypto";
import { del, put } from "@vercel/blob";
import { voiceClipWithModel } from "@zoonk/ai/tasks/audio/voice-clip-with-model";
import { generateLessonIconImage } from "@zoonk/ai/tasks/icons/lesson-icon-image";
import { checkLessonImage } from "@zoonk/ai/tasks/images/image-check";
import { generateImageScene } from "@zoonk/ai/tasks/images/image-scene";
import { generateLessonImage } from "@zoonk/ai/tasks/images/lesson-image";
import { tagLesson } from "@zoonk/ai/tasks/lesson-marks/lesson-marks";
import {
  type ContentFixMediaNeed,
  clipMediaKey,
  readContentFixMedia,
} from "@zoonk/core/content-fixes/media-schema";
import { uploadImage } from "@zoonk/core/images/upload-image";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { organizationFixture } from "@zoonk/testing/fixtures/orgs";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { wordFixture } from "@zoonk/testing/fixtures/words";
import { afterEach, describe, expect, it, vi } from "vitest";
import { serveStoredFiles } from "../_test-utils/stored-files";
import {
  TEST_IMAGE,
  imageProvenance,
  passedCheck,
  sceneFor,
} from "../images/_test-utils/image-results";
import { drawnIcon } from "../marks/_test-utils/icon-results";
import { backgroundTaskWorkflow } from "./background-task-workflow";

const SPEECH_PROVENANCE = {
  generatedAt: "2026-11-13T12:00:00.000Z",
  latencyMs: 1,
  model: "openai/gpt-voice",
  promptVersion: "test",
  provider: "openai",
  requestedModel: "openai/gpt-voice",
  runId: "speech-run",
  usage: {},
};

const clip = { language: "en", model: "Word", text: "rental" } as const;
const wordClip = { ...clip, key: clipMediaKey(clip), kind: "clip" } as const;

async function owedWordFix(needs: ContentFixMediaNeed[] = [wordClip]) {
  const [organization, proposer] = await Promise.all([
    organizationFixture(),
    userFixture({ role: "admin" }),
  ]);

  const word = await wordFixture({ organizationId: organization.id, targetLanguage: "en" });

  const fix = foundRow(
    await db
      .insert(tables.contentFixes)
      .values({
        batchId: randomUUID(),
        changes: [
          {
            clip: {
              after: null,
              before: {
                audioGeneratedAt: null,
                audioModel: null,
                audioPromptVersion: null,
                audioRunId: null,
                audioUrl: null,
              },
            },
            fields: [{ after: "rental", before: word.word, field: "word" }],
            id: word.id,
            model: "Word",
            op: "set",
          },
        ],
        effects: [],
        media: needs.map((need) => ({ need, result: null })),
        mediaOwedAt: new Date(),
        proposerClientId: "test",
        proposerId: proposer.id,
        reason: "Test fix",
        unit: "word",
        unitId: word.id,
      })
      .returning(),
  );

  return { fix, proposer };
}

function mediaTask({ fixId, userId }: { fixId: string; userId: string }) {
  return backgroundTaskWorkflow({
    id: randomUUID(),
    input: { fixId },
    key: fixId,
    kind: "prepareContentFixMedia",
    revision: 0,
    userId,
  });
}

function storeUploads() {
  serveStoredFiles();

  vi.mocked(put).mockImplementation(async (pathname) => ({
    contentDisposition: "inline",
    contentType: "application/octet-stream",
    downloadUrl: `https://blob.test/${pathname}`,
    etag: "",
    pathname,
    url: `https://blob.test/${pathname}`,
  }));
}

const picture = { key: "picture", kind: "picture", language: "en", request: "A wax seal" } as const;

function mockPictureCheck(passed: boolean) {
  vi.mocked(uploadImage).mockImplementation(async ({ fileName }) => ({
    data: `https://blob.test/${fileName}-${randomUUID()}`,
    error: null,
  }));

  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(TEST_IMAGE, { headers: { "content-type": "image/webp" } })),
  );

  vi.mocked(generateImageScene).mockResolvedValue({ data: sceneFor(picture.request) } as never);

  vi.mocked(generateLessonImage).mockResolvedValue({
    data: { image: { mediaType: "image/webp", uint8Array: TEST_IMAGE } },
    prompt: "test prompt",
    provenance: imageProvenance,
  } as never);

  vi.mocked(checkLessonImage).mockResolvedValue({
    data: { ...passedCheck.data, passed, problems: passed ? [] : ["wrong object"] },
  } as never);
}

describe("files a write forgot", () => {
  it("are owed until the store has deleted them", async () => {
    const { id: userId } = await userFixture();
    const input = { files: ["https://store.example/logo.webp"], folders: [], publicFolders: [] };
    const [key] = input.files;
    const owed = { input, key: key ?? "", kind: "removeFiles" as const, userId };
    const { id, revision } = foundRow(await db.insert(tables.followUps).values(owed).returning());
    const run = () => backgroundTaskWorkflow({ ...owed, id, revision });
    const countOwed = () => db.$count(tables.followUps, eq(tables.followUps.id, id));

    vi.mocked(del).mockRejectedValueOnce(new Error("The store is down"));

    await expect(run()).rejects.toThrow("The store is down");
    await expect(countOwed()).resolves.toBe(1);

    await run();

    expect(vi.mocked(del).mock.lastCall).toStrictEqual([input.files]);
    await expect(countOwed()).resolves.toBe(0);
  });
});

describe("preparing media for a proposed content fix", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("stores the clip of the fix's new text on the fix, ready for approval", async () => {
    const { fix, proposer } = await owedWordFix();

    storeUploads();

    vi.mocked(voiceClipWithModel).mockResolvedValue({
      clip: {
        audio: new Uint8Array([1, 2, 3]),
        durationMs: 900,
        format: "mp3",
        provenance: SPEECH_PROVENANCE,
      },
      status: "voiced",
    });

    await mediaTask({ fixId: fix.id, userId: proposer.id });

    expect(vi.mocked(voiceClipWithModel)).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ language: "en", text: "rental" }),
    );

    await expect(
      db.query.contentFixes.findFirst({ where: { id: fix.id } }).then(foundRow),
    ).resolves.toMatchObject({
      media: [
        {
          need: wordClip,
          result: {
            kind: "clip",
            provenance: { runId: SPEECH_PROVENANCE.runId },
            url: expect.stringContaining("blob.test"),
          },
        },
      ],
      mediaOwedAt: null,
    });
  });

  it("records a clip no voice could make, so the fix can't be approved", async () => {
    const { fix, proposer } = await owedWordFix();

    vi.mocked(voiceClipWithModel).mockResolvedValue({
      reason: "The voice returned silent audio",
      status: "rejected",
    });

    await mediaTask({ fixId: fix.id, userId: proposer.id });

    await expect(
      db.query.contentFixes.findFirst({ where: { id: fix.id } }).then(foundRow),
    ).resolves.toMatchObject({ media: [{ result: "failed" }], mediaOwedAt: expect.any(Date) });
  });

  it("saves a checked picture and a shared idea icon for the reviewer", async () => {
    const icon = {
      key: "map:seal",
      kind: "ideaIcon" as const,
      need: { description: "A wax seal", name: "wax seal", searchWords: ["wax"] },
    };

    const { fix, proposer } = await owedWordFix([picture, icon]);
    mockPictureCheck(true);
    vi.mocked(generateLessonIconImage).mockResolvedValue(drawnIcon as never);

    await mediaTask({ fixId: fix.id, userId: proposer.id });

    expect(checkLessonImage).toHaveBeenCalledOnce();
    expect(generateLessonIconImage).toHaveBeenCalledOnce();

    const stored = foundRow(await db.query.contentFixes.findFirst({ where: { id: fix.id } }));
    const media = readContentFixMedia(stored.media);

    expect(stored.mediaOwedAt).toBeNull();

    expect(media).toMatchObject([
      { need: picture, result: { kind: "picture", url: expect.stringContaining("blob.test") } },
      { need: icon, result: { kind: "ideaIcon", url: expect.stringContaining("blob.test") } },
    ]);

    const result = media[0]?.result;

    if (!result || result === "failed" || result.kind !== "picture") {
      throw new Error("Expected a checked picture");
    }

    await expect(
      db.query.mediaAssets.findFirst({ where: { id: result.mediaAssetId } }).then(foundRow),
    ).resolves.toMatchObject({ checkOwedAt: null, url: result.url });
  });

  it("draws a picture its check rejects once more from what the check found", async () => {
    const { fix, proposer } = await owedWordFix([picture]);
    mockPictureCheck(true);

    vi.mocked(checkLessonImage).mockResolvedValueOnce({
      data: { ...passedCheck.data, passed: false, problems: ["the seal is blue"] },
    } as never);

    await mediaTask({ fixId: fix.id, userId: proposer.id });

    const drawnFrom = { corrections: ["the seal is blue"] };
    const plannedFrom = { findings: ["the seal is blue"], textAllowed: true };

    expect(generateImageScene).toHaveBeenLastCalledWith(expect.objectContaining(plannedFrom));
    expect(generateLessonImage).toHaveBeenLastCalledWith(expect.objectContaining(drawnFrom));

    await expect(
      db.query.contentFixes.findFirst({ where: { id: fix.id } }).then(foundRow),
    ).resolves.toMatchObject({ media: [{ result: { kind: "picture" } }], mediaOwedAt: null });
  });

  it("keeps the fix waiting, with what's wrong, when a picture and its redraw fail their checks", async () => {
    const { fix, proposer } = await owedWordFix([picture]);
    mockPictureCheck(false);

    await mediaTask({ fixId: fix.id, userId: proposer.id });

    expect(checkLessonImage).toHaveBeenCalledTimes(2);

    await expect(
      db.query.contentFixes.findFirst({ where: { id: fix.id } }).then(foundRow),
    ).resolves.toMatchObject({
      media: [{ need: picture, problems: ["wrong object"], result: "failed" }],
      mediaOwedAt: expect.any(Date),
    });

    await expect(
      db.$count(
        tables.mediaAssets,
        matching.mediaAssets({ reuseKey: { like: `image:fix:${fix.id}:%` } }),
      ),
    ).resolves.toBe(0);
  });

  it("marks the example a rewritten explanation lacks, and a failed marking never holds the fix", async () => {
    const marks = {
      kept: [{ example: null, underline: null }],
      key: "marks",
      kind: "marks" as const,
      language: "en",
      lessonTitle: "Halves",
      screens: [
        {
          hasVisual: false,
          kind: "explanation" as const,
          text: "Halves are equal parts. Two halves of an orange make one orange.",
          title: null,
        },
      ],
    };

    const example = "Two halves of an orange make one orange.";

    vi.mocked(tagLesson).mockResolvedValueOnce({
      data: { ideas: [], screens: [{ example, icon: null, ideaIndex: null, underline: null }] },
    } as never);

    const marked = await owedWordFix([marks]);
    await mediaTask({ fixId: marked.fix.id, userId: marked.proposer.id });

    await expect(
      db.query.contentFixes.findFirst({ where: { id: marked.fix.id } }).then(foundRow),
    ).resolves.toMatchObject({
      media: [{ result: { kind: "marks", screens: [{ example, underline: null }] } }],
      mediaOwedAt: null,
    });

    vi.mocked(tagLesson).mockRejectedValue(new Error("The model is unavailable"));
    const failed = await owedWordFix([marks]);
    await mediaTask({ fixId: failed.fix.id, userId: failed.proposer.id });

    await expect(
      db.query.contentFixes.findFirst({ where: { id: failed.fix.id } }).then(foundRow),
    ).resolves.toMatchObject({
      media: [{ result: { kind: "marks", screens: [] } }],
      mediaOwedAt: null,
    });
  });
});
