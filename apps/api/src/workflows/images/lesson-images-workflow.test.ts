import { randomUUID } from "node:crypto";
import { checkLessonImage } from "@zoonk/ai/tasks/images/image-check";
import { letters, readPictureChoices } from "@zoonk/ai/tasks/images/image-choice";
import { generateImageScene } from "@zoonk/ai/tasks/images/image-scene";
import { describeImageScene } from "@zoonk/ai/tasks/images/image-scene-schema";
import { generateLessonImage } from "@zoonk/ai/tasks/images/lesson-image";
import { uploadImage } from "@zoonk/core/images/upload-image";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { activityContentFixtures } from "@zoonk/testing/fixtures/activity-contents";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { libraryStepFixture, mediaAssetFixture } from "@zoonk/testing/fixtures/library-steps";
import { pictureCheckContent } from "@zoonk/testing/fixtures/playable-step-contents";
import { buildImageReuseKey } from "@zoonk/utils/identity-key";
import { seededShuffle } from "@zoonk/utils/seeded-random";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sleep } from "workflow";
import { getRun } from "workflow/api";
import { mockHookConflict } from "../../../mocks/workflow";
import { TEST_IMAGE, imageProvenance, passedCheck, sceneFor } from "./_test-utils/image-results";
import { lessonImagesWorkflow } from "./lesson-images-workflow";

vi.mock(import("@zoonk/ai/tasks/images/image-choice"), async (importOriginal) => ({
  ...(await importOriginal()),
  readPictureChoices: vi.fn(),
}));

function serveStoredPictures() {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(TEST_IMAGE, { headers: { "content-type": "image/webp" } })),
  );
}

function explanation(prompt: string) {
  return { image: { alt: `A drawing of a ${prompt}`, prompt }, text: "One idea on this screen." };
}

function markedScreens({ lessonId, prompts }: { lessonId: string; prompts: string[] }) {
  return Promise.all(
    prompts.map((prompt, index) =>
      libraryStepFixture({ content: explanation(prompt), lessonId, position: index }),
    ),
  );
}

function numberedScreen({ lessonId }: { lessonId: string }) {
  const diagram = activityContentFixtures.labeledDiagram;
  const prompt = `${diagram.fields.picture.prompt} ${randomUUID()}`;

  return libraryStepFixture({
    content: {
      ...diagram,
      fields: { ...diagram.fields, picture: { ...diagram.fields.picture, prompt } },
    },
    kind: "activity",
    lessonId,
  });
}

function runStatuses(initial: Record<string, string>): Record<string, string> {
  const statuses = { ...initial };

  vi.mocked(getRun).mockImplementation(
    (runId) =>
      ({
        exists: Promise.resolve(true),
        status: Promise.resolve(statuses[runId] ?? "completed"),
      }) as never,
  );

  return statuses;
}

async function linkPicture(stepId?: string) {
  const asset = await mediaAssetFixture();

  await db
    .update(tables.steps)
    .set({ mediaAssetId: asset.id })
    .where(eq(tables.steps.id, stepId ?? ""));
}

const rejectedCheck = { data: { ...passedCheck.data, passed: false, problems: ["wrong object"] } };

function lessonPictures(lessonId: string) {
  return db.query.steps.findMany({
    columns: { mediaAssetId: true },
    orderBy: { position: "asc" },
    where: { lessonId },
  });
}

describe(lessonImagesWorkflow, () => {
  beforeEach(() => {
    vi.mocked(generateImageScene).mockImplementation(({ request }) =>
      Promise.resolve({ data: sceneFor(request) } as never),
    );

    vi.mocked(generateLessonImage).mockResolvedValue({
      data: { image: { mediaType: "image/webp", uint8Array: TEST_IMAGE } },
      prompt: "test prompt",
      provenance: imageProvenance,
    } as never);

    vi.mocked(checkLessonImage).mockResolvedValue(passedCheck as never);

    vi.mocked(uploadImage).mockImplementation(({ fileName }) =>
      Promise.resolve({ data: `https://blob.test/${fileName}-${randomUUID()}`, error: null }),
    );

    serveStoredPictures();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("checks each new picture against its alt and replaces one its check rejects with a redraw", async () => {
    const lesson = await libraryLessonFixture();
    const [rejectedPrompt, passedPrompt] = [`globe ${randomUUID()}`, `compass ${randomUUID()}`];
    await markedScreens({ lessonId: lesson.id, prompts: [rejectedPrompt, passedPrompt] });

    const isRejected = (scene: { focalObject: string }) =>
      scene.focalObject.includes(rejectedPrompt);

    vi.mocked(checkLessonImage).mockImplementation(async ({ scene }) =>
      isRejected(scene) &&
      vi.mocked(checkLessonImage).mock.calls.filter(([params]) => isRejected(params.scene))
        .length === 1
        ? (rejectedCheck as never)
        : (passedCheck as never),
    );

    await expect(lessonImagesWorkflow({ lessonId: lesson.id })).resolves.toStrictEqual({
      failed: 0,
      generated: 2,
      reused: 0,
    });

    const steps = await db.query.steps.findMany({
      orderBy: { position: "asc" },
      where: { lessonId: lesson.id },
      with: { mediaAsset: true },
    });

    expect(checkLessonImage).toHaveBeenCalledTimes(3);

    const alts = vi.mocked(checkLessonImage).mock.calls.map(([params]) => params.alt);

    expect(alts.filter((alt) => alt === `A drawing of a ${rejectedPrompt}`)).toHaveLength(2);
    expect(alts.filter((alt) => alt === `A drawing of a ${passedPrompt}`)).toHaveLength(1);

    expect(generateImageScene).toHaveBeenLastCalledWith(
      expect.objectContaining({
        alt: `A drawing of a ${rejectedPrompt}`,
        findings: ["wrong object"],
      }),
    );

    expect(generateLessonImage).toHaveBeenLastCalledWith(
      expect.objectContaining({ corrections: ["wrong object"] }),
    );

    const redraw = await vi.mocked(uploadImage).mock.results[2]?.value;

    expect(uploadImage).toHaveBeenCalledTimes(3);
    expect(steps[0]?.mediaAsset?.url).toBe(redraw?.data);
    expect(steps[1]?.mediaAsset?.url).not.toBe(redraw?.data);
  });

  it("takes a picture out of use when its one redraw fails its check too", async () => {
    const lesson = await libraryLessonFixture();
    await markedScreens({ lessonId: lesson.id, prompts: [`kidney ${randomUUID()}`] });
    vi.mocked(checkLessonImage).mockResolvedValue(rejectedCheck as never);

    await expect(lessonImagesWorkflow({ lessonId: lesson.id })).resolves.toStrictEqual({
      failed: 0,
      generated: 1,
      reused: 0,
    });

    expect(generateLessonImage).toHaveBeenCalledTimes(2);
    expect(checkLessonImage).toHaveBeenCalledTimes(2);
    await expect(lessonPictures(lesson.id)).resolves.toStrictEqual([{ mediaAssetId: null }]);
  });

  it("shows a picture only once it passes its check, so a rejected one is never seen", async () => {
    const lesson = await libraryLessonFixture();

    const step = await libraryStepFixture({
      content: explanation(`anchor ${randomUUID()}`),
      lessonId: lesson.id,
    });

    const linkedAtEachCheck: (string | null)[] = [];

    vi.mocked(checkLessonImage).mockImplementation(async () => {
      const row = foundRow(await db.query.steps.findFirst({ where: { id: step.id } }));
      linkedAtEachCheck.push(row.mediaAssetId);
      return (linkedAtEachCheck.length === 1 ? rejectedCheck : passedCheck) as never;
    });

    await expect(lessonImagesWorkflow({ lessonId: lesson.id })).resolves.toStrictEqual({
      failed: 0,
      generated: 1,
      reused: 0,
    });

    const redraw = await vi.mocked(uploadImage).mock.results[1]?.value;

    const shown = foundRow(
      await db.query.steps.findFirst({ where: { id: step.id }, with: { mediaAsset: true } }),
    );

    expect(linkedAtEachCheck).toStrictEqual([null, null]);
    expect(shown.mediaAsset?.url).toBe(redraw?.data);
    expect(shown.pictureAvailableAt).toStrictEqual(expect.any(Date));
    expect(checkLessonImage).toHaveBeenCalledTimes(2);
  });

  it("never shows a picture whose check couldn't run, and shows it once the lesson's next run checks it", async () => {
    const lesson = await libraryLessonFixture();
    await markedScreens({ lessonId: lesson.id, prompts: [`lantern ${randomUUID()}`] });
    vi.mocked(checkLessonImage).mockRejectedValue(new Error("Every checker is down"));

    await expect(lessonImagesWorkflow({ lessonId: lesson.id })).resolves.toMatchObject({
      failed: 1,
    });

    await expect(lessonPictures(lesson.id)).resolves.toStrictEqual([{ mediaAssetId: null }]);

    vi.mocked(checkLessonImage).mockResolvedValue(passedCheck as never);
    await lessonImagesWorkflow({ lessonId: lesson.id });

    expect(generateLessonImage).toHaveBeenCalledOnce();

    await expect(lessonPictures(lesson.id)).resolves.toStrictEqual([
      { mediaAssetId: expect.any(String) },
    ]);
  });

  it("leaves a numbered question without its picture when the redraw fails too, and draws it no more", async () => {
    const lesson = await libraryLessonFixture();
    const step = await numberedScreen({ lessonId: lesson.id });
    vi.mocked(checkLessonImage).mockResolvedValue(rejectedCheck as never);

    await lessonImagesWorkflow({ lessonId: lesson.id });

    await expect(
      db.query.steps.findFirst({ where: { id: step.id } }).then(foundRow),
    ).resolves.toMatchObject({
      mediaAssetId: null,
      pictureAvailableAt: null,
      pictureRemovedAt: expect.any(Date),
    });

    vi.mocked(generateLessonImage).mockClear();

    await expect(lessonImagesWorkflow({ lessonId: lesson.id })).resolves.toStrictEqual({
      failed: 0,
      generated: 0,
      reused: 0,
    });

    expect(generateLessonImage).not.toHaveBeenCalled();
  });

  it("checks the redraw of a lesson's opening scene like any picture's", async () => {
    const lesson = await libraryLessonFixture();
    const alt = `Fábio corta a mão numa lata ${randomUUID()}`;

    await libraryStepFixture({
      content: {
        image: { alt, prompt: "A hand with a small cut" },
        text: "Fábio corta a mão.",
        variant: "text",
      },
      kind: "hook",
      lessonId: lesson.id,
    });

    vi.mocked(checkLessonImage).mockResolvedValue(rejectedCheck as never);

    await lessonImagesWorkflow({ lessonId: lesson.id });

    expect(checkLessonImage).toHaveBeenCalledTimes(2);
    expect(generateLessonImage).toHaveBeenCalledTimes(2);

    expect(generateImageScene).toHaveBeenLastCalledWith(
      expect.objectContaining({ alt, findings: ["wrong object"] }),
    );

    await expect(lessonPictures(lesson.id)).resolves.toStrictEqual([{ mediaAssetId: null }]);
  });

  it("waits for the images run already drawing the lesson, then draws only what it left", async () => {
    const lesson = await libraryLessonFixture();

    const [drawnByOther, left] = await markedScreens({
      lessonId: lesson.id,
      prompts: [`atlas ${randomUUID()}`, `sextant ${randomUUID()}`],
    });

    const statuses = runStatuses({ "drawing-run": "running" });
    mockHookConflict({ returnValue: Promise.resolve(null), runId: "drawing-run" });

    vi.mocked(sleep).mockImplementationOnce(async () => {
      await linkPicture(drawnByOther?.id);
      statuses["drawing-run"] = "completed";
      mockHookConflict(null);
    });

    await expect(lessonImagesWorkflow({ lessonId: lesson.id })).resolves.toStrictEqual({
      failed: 0,
      generated: 1,
      reused: 0,
    });

    expect(sleep).toHaveBeenCalledOnce();
    expect(generateLessonImage).toHaveBeenCalledOnce();

    await expect(
      db.query.steps.findFirst({ where: { id: foundRow(left).id } }).then(foundRow),
    ).resolves.toMatchObject({ mediaAssetId: expect.any(String) });
  });

  it("takes its turn after another waiting run that took the token first, drawing nothing it drew", async () => {
    const lesson = await libraryLessonFixture();

    const [missing] = await markedScreens({
      lessonId: lesson.id,
      prompts: [`quill ${randomUUID()}`],
    });

    const statuses = runStatuses({ "drawing-run": "running", "waiting-run": "running" });
    mockHookConflict({ returnValue: Promise.resolve(null), runId: "drawing-run" });

    vi.mocked(sleep)
      .mockImplementationOnce(async () => {
        statuses["drawing-run"] = "completed";
        mockHookConflict({ returnValue: Promise.resolve(null), runId: "waiting-run" });
      })
      .mockImplementationOnce(async () => {
        await linkPicture(missing?.id);
        statuses["waiting-run"] = "completed";
        mockHookConflict(null);
      });

    await expect(lessonImagesWorkflow({ lessonId: lesson.id })).resolves.toStrictEqual({
      failed: 0,
      generated: 0,
      reused: 0,
    });

    expect(sleep).toHaveBeenCalledTimes(2);
    expect(generateLessonImage).not.toHaveBeenCalled();
  });

  it("reuses a picture of the same scene and draws the rest", async () => {
    const [reusedPrompt, drawnPrompt] = [`scale ${randomUUID()}`, `coin ${randomUUID()}`];
    const reusedScene = sceneFor(reusedPrompt);

    const [lesson, existing] = await Promise.all([
      libraryLessonFixture(),
      mediaAssetFixture({
        prompt: describeImageScene(reusedScene),
        reuseKey: buildImageReuseKey({
          alt: `A drawing of a ${reusedPrompt}`,
          canvas: "landscape",
          language: null,
          prompt: describeImageScene(reusedScene),
        }),
        styleVersion: 1,
      }),
    ]);

    const [reusedStep, drawnStep] = await Promise.all([
      libraryStepFixture({ content: explanation(reusedPrompt), lessonId: lesson.id, position: 0 }),
      libraryStepFixture({ content: explanation(drawnPrompt), lessonId: lesson.id, position: 2 }),
    ]);

    await expect(lessonImagesWorkflow({ lessonId: lesson.id })).resolves.toStrictEqual({
      failed: 0,
      generated: 1,
      reused: 1,
    });

    const steps = await db.query.steps.findMany({
      orderBy: { position: "asc" },
      where: { id: { in: [reusedStep.id, drawnStep.id] } },
    });

    expect(steps[0]?.mediaAssetId).toBe(existing.id);
    expect(steps[1]?.mediaAssetId).toStrictEqual(expect.any(String));
    expect(generateLessonImage).toHaveBeenCalledOnce();

    await expect(lessonImagesWorkflow({ lessonId: lesson.id })).resolves.toStrictEqual({
      failed: 0,
      generated: 0,
      reused: 0,
    });
  });

  it("withholds every choice after an unclear read until the daily redraw", async () => {
    const lesson = await libraryLessonFixture();

    const step = await libraryStepFixture({
      content: pictureCheckContent,
      kind: "check",
      lessonId: lesson.id,
    });

    vi.mocked(readPictureChoices).mockResolvedValueOnce({
      data: { feature: "Two pointed arches", pick: "unclear" },
    } as never);

    await expect(lessonImagesWorkflow({ lessonId: lesson.id })).resolves.toMatchObject({
      failed: 3,
    });

    await expect(
      db.$count(tables.stepOptionPictures, eq(tables.stepOptionPictures.stepId, step.id)),
    ).resolves.toBe(0);

    await expect(
      db.query.steps.findFirst({ where: { id: step.id } }).then(foundRow),
    ).resolves.toMatchObject({ pictureRemovedAt: expect.any(Date) });

    await expect(lessonImagesWorkflow({ lessonId: lesson.id })).resolves.toStrictEqual({
      failed: 0,
      generated: 0,
      reused: 0,
    });

    await db
      .update(tables.steps)
      .set({ pictureRedraws: 1, pictureRemovedAt: null })
      .where(eq(tables.steps.id, step.id));

    vi.mocked(readPictureChoices).mockResolvedValueOnce({
      data: {
        feature: "One pointed arch",
        pick: letters[
          seededShuffle(pictureCheckContent.options, step.id).findIndex(
            (option) => option.isCorrect,
          )
        ],
      },
    } as never);

    await expect(lessonImagesWorkflow({ lessonId: lesson.id })).resolves.toStrictEqual({
      failed: 0,
      generated: 3,
      reused: 0,
    });

    await expect(
      db.$count(tables.stepOptionPictures, eq(tables.stepOptionPictures.stepId, step.id)),
    ).resolves.toBe(3);
  });

  it("draws a picture for each option of a question whose options are pictures, and checks each", async () => {
    const lesson = await libraryLessonFixture();
    const drawing = randomUUID();

    const content = {
      ...pictureCheckContent,
      options: pictureCheckContent.options.map((option) => ({
        ...option,
        picture: { ...option.picture, prompt: `${option.picture.prompt} ${drawing}` },
      })),
    };

    const step = await libraryStepFixture({ content, kind: "check", lessonId: lesson.id });

    vi.mocked(readPictureChoices).mockImplementationOnce(async (input) => {
      expect(Object.keys(input).toSorted()).toStrictEqual(["analytics", "images", "question"]);
      expect(input.question).toBe(content.question);
      expect(input.images).toHaveLength(3);

      await expect(
        db.$count(tables.stepOptionPictures, eq(tables.stepOptionPictures.stepId, step.id)),
      ).resolves.toBe(0);

      return {
        data: {
          feature: "Pointed arch",
          pick: letters[
            seededShuffle(content.options, step.id).findIndex((item) => item.isCorrect)
          ],
        },
      } as never;
    });

    await expect(lessonImagesWorkflow({ lessonId: lesson.id })).resolves.toStrictEqual({
      failed: 0,
      generated: 3,
      reused: 0,
    });

    const pictures = await db.query.stepOptionPictures.findMany({
      orderBy: { optionId: "asc" },
      where: { stepId: step.id },
    });

    expect(pictures.map((picture) => picture.optionId)).toStrictEqual([
      "baroque",
      "gothic",
      "romanesque",
    ]);

    expect(new Set(pictures.map((picture) => picture.mediaAssetId)).size).toBe(3);
    expect(checkLessonImage).toHaveBeenCalledTimes(3);

    await expect(db.query.steps.findFirst({ where: { id: step.id } })).resolves.toMatchObject({
      mediaAssetId: null,
    });

    await expect(lessonImagesWorkflow({ lessonId: lesson.id })).resolves.toStrictEqual({
      failed: 0,
      generated: 0,
      reused: 0,
    });
  });

  it("draws the other screens when one screen's picture fails, and the next run draws only that one", async () => {
    const lesson = await libraryLessonFixture();
    const [failingPrompt, drawnPrompt] = [`prism ${randomUUID()}`, `lens ${randomUUID()}`];
    await markedScreens({ lessonId: lesson.id, prompts: [failingPrompt, drawnPrompt] });

    vi.mocked(generateImageScene).mockImplementation(({ request }) =>
      request === failingPrompt
        ? Promise.reject(new Error("Provider unavailable"))
        : Promise.resolve({ data: sceneFor(request) } as never),
    );

    await expect(lessonImagesWorkflow({ lessonId: lesson.id })).resolves.toStrictEqual({
      failed: 1,
      generated: 1,
      reused: 0,
    });

    const [failed, drawn] = await lessonPictures(lesson.id);

    expect(failed?.mediaAssetId).toBeNull();
    expect(drawn?.mediaAssetId).toStrictEqual(expect.any(String));

    vi.mocked(generateImageScene).mockImplementation(({ request }) =>
      Promise.resolve({ data: sceneFor(request) } as never),
    );

    vi.mocked(generateLessonImage).mockClear();

    await expect(lessonImagesWorkflow({ lessonId: lesson.id })).resolves.toStrictEqual({
      failed: 0,
      generated: 1,
      reused: 0,
    });

    expect(generateLessonImage).toHaveBeenCalledOnce();

    await expect(lessonPictures(lesson.id)).resolves.toStrictEqual([
      { mediaAssetId: expect.any(String) },
      drawn,
    ]);
  });
});
