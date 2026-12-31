import { randomUUID } from "node:crypto";
import { chooseServiceTier } from "@zoonk/ai/provider-options";
import { checkLessonImage } from "@zoonk/ai/tasks/images/image-check";
import { describeImageScene } from "@zoonk/ai/tasks/images/image-scene-schema";
import { db, foundRow, tables } from "@zoonk/db";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { libraryStepFixture, mediaAssetFixture } from "@zoonk/testing/fixtures/library-steps";
import { pictureCheckContent } from "@zoonk/testing/fixtures/playable-step-contents";
import { itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { buildImageReuseKey } from "@zoonk/utils/identity-key";
import { beforeEach, describe, expect, it } from "vitest";
import { serveStoredFile, storeBlobUploads } from "../../_test-utils/blob-uploads";
import { generatedProvenance } from "../../_test-utils/generated-provenance";
import { getScreenPictures } from "../../lesson-player/_utils/screen-pictures";
import { createStepImage } from "./_test-utils/create-step-image";
import {
  TEST_MAP,
  drawTestImage,
  mockDrawnImages,
  mockImageChecks,
  mockImageScene,
  mockLessonMap,
  mockMapCheck,
  testScene,
} from "./_test-utils/image-mocks";
import {
  type PictureRedraw,
  checkImageAsset,
  planImageAssetAgain,
  redrawImageAsset,
  removeImageAsset,
  replaceImageAsset,
} from "./check-image-asset";

const alt = "Mão com um pequeno corte na pele e micróbios entrando pelo corte.";

function usable(redraw: PictureRedraw | { flaw: string }): PictureRedraw {
  if ("flaw" in redraw) {
    throw new Error(redraw.flaw);
  }

  return redraw;
}

async function owedCheckOf(assetId: string) {
  const { checkOwedAt } = foundRow(
    await db.query.mediaAssets.findFirst({ where: { id: assetId } }),
  );

  return checkOwedAt;
}

async function shownPicture() {
  const [asset, lesson, skill] = await Promise.all([
    mediaAssetFixture({
      alt,
      checkOwedAt: new Date(),
      scene: testScene({ focalObject: `a ${randomUUID()} map` }),
    }),
    libraryLessonFixture(),
    skillFixture(),
  ]);

  const [step, item] = await Promise.all([
    libraryStepFixture({
      lessonId: lesson.id,
      mediaAssetId: asset.id,
      pictureAvailableAt: new Date("2020-01-01T00:00:00Z"),
      position: 0,
      updatedAt: new Date(Date.now() - MS_PER_DAY),
    }),
    itemFixture({ mediaAssetId: asset.id, skillId: skill.id }),
  ]);

  return { asset, item, step };
}

function redrawOf(scene = testScene({ focalObject: `a ${randomUUID()} hand` })): PictureRedraw {
  return {
    height: 32,
    provenance: generatedProvenance({ runId: "redraw-run" }),
    reuseKey: `image:replanned:${randomUUID()}`,
    scene,
    url: `https://blob.test/${randomUUID()}-step.webp`,
    width: 48,
  };
}

describe(checkImageAsset, () => {
  let readStoredFile: ReturnType<typeof serveStoredFile>;

  beforeEach(async () => {
    readStoredFile = serveStoredFile({
      data: new Uint8Array(await drawTestImage()),
      mediaType: "image/webp",
    });
  });

  it("passes a shown picture its check accepts against the alt it was drawn for, checking it at flex, so it no longer owes its check", async () => {
    const { asset } = await shownPicture();
    mockImageChecks([true]);

    await expect(checkImageAsset({ assetId: asset.id })).resolves.toStrictEqual({
      status: "passed",
    });

    expect(readStoredFile).toHaveBeenCalledWith(asset.url);

    expect(checkLessonImage).toHaveBeenCalledWith(
      expect.objectContaining({ alt, serviceTier: chooseServiceTier({ wait: "soon" }) }),
    );

    await expect(owedCheckOf(asset.id)).resolves.toBeNull();
  });

  it("returns what the check found, and the picture still owes its check until a redraw replaces it", async () => {
    const { asset } = await shownPicture();
    mockImageChecks([false]);

    await expect(checkImageAsset({ assetId: asset.id })).resolves.toStrictEqual({
      findings: ["shows a different object"],
      status: "rejected",
    });

    await expect(owedCheckOf(asset.id)).resolves.toStrictEqual(asset.checkOwedAt);
  });

  it("checks a redraw's own file against its own scene, leaving the picture owed until the redraw replaces it", async () => {
    const { asset } = await shownPicture();
    const redraw = redrawOf();
    mockImageChecks([true]);

    await expect(checkImageAsset({ assetId: asset.id, redraw })).resolves.toStrictEqual({
      status: "passed",
    });

    expect(readStoredFile).toHaveBeenCalledExactlyOnceWith(redraw.url);

    expect(checkLessonImage).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ alt, scene: redraw.scene }),
    );

    await expect(owedCheckOf(asset.id)).resolves.toStrictEqual(asset.checkOwedAt);
  });
});

describe("a map's check", () => {
  it("reads the places the map names, even once it's stored, never its picture", async () => {
    const { asset } = await shownPicture();
    storeBlobUploads();
    mockLessonMap(TEST_MAP);

    const redraw = usable(
      await redrawImageAsset({
        assetId: asset.id,
        corrections: [],
        scene: testScene({ focalObject: `a ${randomUUID()} map`, kind: "map" }),
      }),
    );

    await replaceImageAsset({ assetId: asset.id, redraw });
    serveStoredFile({ data: new Uint8Array(await drawTestImage()), mediaType: "image/webp" });
    const check = mockMapCheck(["Latvia is highlighted, not Estonia"]);
    const pictureCheck = mockImageChecks([]);

    await expect(checkImageAsset({ assetId: asset.id })).resolves.toStrictEqual({
      findings: ["Latvia is highlighted, not Estonia"],
      status: "rejected",
    });

    expect(check).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ alt, map: TEST_MAP }));
    expect(pictureCheck).not.toHaveBeenCalled();
  });
});

describe(planImageAssetAgain, () => {
  it("plans the scene again with what only the failed scene says, since a question's alt hides its answer", async () => {
    const labels = [{ target: "the cut", text: "corte" }];

    const focalObject = `a ${randomUUID()} skin section with nuclei of different sizes`;

    const asset = await mediaAssetFixture({
      alt,
      language: "pt",
      scene: testScene({ focalObject, labels }),
    });

    const replanned = testScene({ focalObject: `a ${randomUUID()} hand with a small cut` });
    const sceneSpy = mockImageScene(replanned);
    const findings = ["shows a skin section with no hand"];

    await expect(planImageAssetAgain({ assetId: asset.id, findings })).resolves.toStrictEqual({
      ...replanned,
      labels,
    });

    expect(sceneSpy).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        alt,
        findings,
        language: "pt",
        request: expect.stringContaining(focalObject),
        textAllowed: true,
      }),
    );
  });
});

describe(redrawImageAsset, () => {
  beforeEach(() => {
    storeBlobUploads();
  });

  it("draws a square option picture square with the check's findings, storing it apart from the picture", async () => {
    const asset = await mediaAssetFixture({ height: 1024, scene: testScene(), width: 1024 });
    const scene = testScene({ focalObject: `a ${randomUUID()} doorway` });
    const findings = ["shows a window, not a doorway"];
    const drawSpy = mockDrawnImages([await drawTestImage()]);

    const redraw = usable(
      await redrawImageAsset({ assetId: asset.id, corrections: findings, scene }),
    );

    expect(redraw).toMatchObject({ scene, url: expect.stringContaining("https://blob.test/") });
    expect(redraw.url).not.toBe(asset.url);

    expect(drawSpy).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ canvas: "square", corrections: findings, scene }),
    );

    await expect(
      db.query.mediaAssets.findFirst({ where: { id: asset.id } }).then(foundRow),
    ).resolves.toMatchObject({ url: asset.url });
  });
});

describe(replaceImageAsset, () => {
  it("shows the redraw wherever the picture is shown", async () => {
    const { asset, item, step } = await shownPicture();
    const redraw = redrawOf();

    await replaceImageAsset({ assetId: asset.id, redraw });

    const [stored, screen, question] = await Promise.all([
      db.query.mediaAssets.findFirst({ where: { id: asset.id } }).then(foundRow),
      db.query.steps.findFirst({ where: { id: step.id } }).then(foundRow),
      db.query.items.findFirst({ where: { id: item.id } }).then(foundRow),
    ]);

    expect(stored).toMatchObject({
      checkOwedAt: null,
      runId: "redraw-run",
      scene: redraw.scene,
      url: redraw.url,
    });

    expect(screen.mediaAssetId).toBe(asset.id);
    expect(screen.pictureAvailableAt).toStrictEqual(step.pictureAvailableAt);
    expect(screen.updatedAt.getTime()).toBeGreaterThan(step.updatedAt.getTime());
    expect(question.mediaAssetId).toBe(asset.id);
  });

  it("no longer answers a request for the scene it was planned away from", async () => {
    storeBlobUploads();
    const original = testScene({ focalObject: `a ${randomUUID()} skin section` });
    const prompt = describeImageScene(original);

    const [asset, lesson] = await Promise.all([
      mediaAssetFixture({
        prompt,
        reuseKey: buildImageReuseKey({ alt: null, canvas: "landscape", language: null, prompt }),
        scene: original,
      }),
      libraryLessonFixture(),
    ]);

    mockDrawnImages([await drawTestImage(), await drawTestImage()]);

    const redraw = usable(
      await redrawImageAsset({
        assetId: asset.id,
        corrections: ["no hand"],
        scene: testScene({ focalObject: `a ${randomUUID()} hand with a small cut` }),
      }),
    );

    await replaceImageAsset({ assetId: asset.id, redraw });

    const step = await libraryStepFixture({
      content: { image: { alt, prompt: "A skin section" }, text: "Skin keeps germs out." },
      lessonId: lesson.id,
    });

    mockImageScene(original);

    await expect(createStepImage({ stepId: step.id })).resolves.toMatchObject({
      status: "generated",
    });
  });
});

describe(removeImageAsset, () => {
  it("takes a picture out of use, retiring the questions about it", async () => {
    const { asset, item, step } = await shownPicture();

    await removeImageAsset({ assetId: asset.id });

    const [stored, screen, question] = await Promise.all([
      db.query.mediaAssets.findFirst({ where: { id: asset.id } }),
      db.query.steps.findFirst({ where: { id: step.id } }).then(foundRow),
      db.query.items.findFirst({ where: { id: item.id } }),
    ]);

    expect(stored).toBeUndefined();
    expect(screen.mediaAssetId).toBeNull();
    expect(screen.pictureAvailableAt).toBeNull();
    expect(question).toMatchObject({ mediaAssetId: null, retiredAt: expect.any(Date) });
  });

  it("takes an option's picture out of its question, and does nothing once it's gone", async () => {
    const [asset, lesson] = await Promise.all([mediaAssetFixture(), libraryLessonFixture()]);

    const step = await libraryStepFixture({
      content: pictureCheckContent,
      kind: "check",
      lessonId: lesson.id,
      updatedAt: new Date(Date.now() - MS_PER_DAY),
    });

    await db
      .insert(tables.stepOptionPictures)
      .values({ mediaAssetId: asset.id, optionId: "gothic", stepId: step.id });

    await removeImageAsset({ assetId: asset.id });
    await removeImageAsset({ assetId: asset.id });

    const [option, screen] = await Promise.all([
      db.query.stepOptionPictures.findFirst({ where: { optionId: "gothic", stepId: step.id } }),
      db.query.steps.findFirst({ where: { id: step.id } }).then(foundRow),
    ]);

    expect(option).toBeUndefined();
    expect(screen.updatedAt.getTime()).toBeGreaterThan(step.updatedAt.getTime());
  });

  it("stops its screens waiting for it within their picture wait, so learners read its description at once", async () => {
    const [asset, option, lesson] = await Promise.all([
      mediaAssetFixture(),
      mediaAssetFixture(),
      libraryLessonFixture(),
    ]);

    const [, options] = await Promise.all([
      libraryStepFixture({
        content: {
          basis: null,
          image: { alt, prompt: alt },
          options: [
            {
              id: "a",
              isCorrect: true,
              reason: "The cut lets microbes in.",
              text: "Through the cut",
            },
            {
              id: "b",
              isCorrect: false,
              reason: "Unbroken skin keeps them out.",
              text: "Through the palm",
            },
          ],
          question: "Where do the microbes get in?",
        },
        kind: "check",
        lessonId: lesson.id,
        mediaAssetId: asset.id,
        position: 0,
      }),
      libraryStepFixture({
        content: pictureCheckContent,
        kind: "check",
        lessonId: lesson.id,
        position: 1,
      }),
    ]);

    await db
      .insert(tables.stepOptionPictures)
      .values({ mediaAssetId: option.id, optionId: "gothic", stepId: options.id });

    await Promise.all([
      removeImageAsset({ assetId: asset.id }),
      removeImageAsset({ assetId: option.id }),
    ]);

    const screens = await db.query.steps.findMany({
      orderBy: { position: "asc" },
      where: { lessonId: lesson.id },
      with: { mediaAsset: true, optionPictures: { with: { mediaAsset: true } } },
    });

    expect(
      screens.map((row) =>
        getScreenPictures({ content: row.content as object, kind: row.kind, row }),
      ),
    ).toMatchObject([{ image: null, imagePending: false }, { imagePending: false }]);
  });
});
