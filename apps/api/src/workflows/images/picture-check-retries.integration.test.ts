import { randomUUID } from "node:crypto";
import { del } from "@vercel/blob";
import { waitForSleep } from "@workflow/vitest";
import { checkLessonImage } from "@zoonk/ai/tasks/images/image-check";
import { generateImageScene } from "@zoonk/ai/tasks/images/image-scene";
import { generateLessonImage } from "@zoonk/ai/tasks/images/lesson-image";
import { uploadImage } from "@zoonk/core/images/upload-image";
import { findOwedMediaCheck } from "@zoonk/core/library/media/media-checks";
import { db, foundRow } from "@zoonk/db";
import { mediaAssetFixture } from "@zoonk/testing/fixtures/library-steps";
import { recordFailureReports } from "@zoonk/utils/_test-utils/failure-reports";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getRun, start } from "workflow/api";
import {
  BLANK_IMAGE,
  TEST_IMAGE,
  imageProvenance,
  passedCheck,
  sceneFor,
} from "./_test-utils/image-results";
import { pictureChecksWorkflow } from "./picture-checks-workflow";
import type * as MediaChecks from "@zoonk/core/library/media/media-checks";

vi.mock("@vercel/blob", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  del: vi.fn(),
}));

vi.mock("@zoonk/core/library/media/media-checks", async (importOriginal) => {
  const original = await importOriginal<typeof MediaChecks>();
  return { ...original, findOwedMediaCheck: vi.fn(original.findOwedMediaCheck) };
});

vi.mock("@zoonk/ai/tasks/images/image-check", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  checkLessonImage: vi.fn(),
}));

vi.mock("@zoonk/ai/tasks/images/lesson-image", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  generateLessonImage: vi.fn(),
}));

vi.mock("@zoonk/ai/tasks/images/image-scene", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  generateImageScene: vi.fn(),
}));

vi.mock("@zoonk/core/images/upload-image", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  uploadImage: vi.fn(),
}));

const STORED = "https://blob.test/";

function serveStoredPictures() {
  const fetchOther = globalThis.fetch;

  vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) =>
    (input instanceof Request ? input.url : input.toString()).startsWith(STORED)
      ? Promise.resolve(new Response(TEST_IMAGE, { headers: { "content-type": "image/webp" } }))
      : fetchOther(input, init),
  );
}

describe("picture check durability", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("retries only the redraw when storing it fails, never checking or planning the picture again", async () => {
    const original = sceneFor(`a skin section ${randomUUID()}`);
    const replanned = sceneFor(`a hand with a small cut ${randomUUID()}`);

    const asset = await mediaAssetFixture({
      checkOwedAt: new Date(),
      scene: original,
      url: `${STORED}${randomUUID()}.webp`,
    });

    serveStoredPictures();

    vi.mocked(checkLessonImage).mockImplementation(async ({ scene }) =>
      scene.focalObject === original.focalObject
        ? ({ data: { ...passedCheck.data, passed: false, problems: ["no hand"] } } as never)
        : (passedCheck as never),
    );

    vi.mocked(generateImageScene).mockResolvedValue({ data: replanned } as never);

    vi.mocked(generateLessonImage).mockResolvedValue({
      data: { image: { mediaType: "image/webp", uint8Array: TEST_IMAGE } },
      prompt: "test prompt",
      provenance: imageProvenance,
    } as never);

    const storedUrl = `${STORED}${randomUUID()}-redraw.webp`;

    vi.mocked(uploadImage)
      .mockResolvedValueOnce({ data: null, error: new Error("Blob store unavailable") } as never)
      .mockResolvedValue({ data: storedUrl, error: null });

    const run = await start(pictureChecksWorkflow, [{ assetIds: [asset.id] }]);

    await expect(run.returnValue).resolves.toStrictEqual({ passed: 0, removed: 0, replaced: 1 });

    expect(checkLessonImage).toHaveBeenCalledTimes(2);
    expect(generateImageScene).toHaveBeenCalledOnce();
    expect(generateLessonImage).toHaveBeenCalledTimes(2);

    await expect(
      db.query.mediaAssets.findFirst({ where: { id: asset.id } }).then(foundRow),
    ).resolves.toMatchObject({ checkOwedAt: null, scene: replanned, url: storedUrl });
  });

  it("takes a rejected picture out of use once every redraw is a blank frame", async () => {
    const asset = await mediaAssetFixture({
      checkOwedAt: new Date(),
      scene: sceneFor(`a skin section ${randomUUID()}`),
      url: `${STORED}${randomUUID()}.webp`,
    });

    serveStoredPictures();

    vi.mocked(checkLessonImage).mockResolvedValue({
      data: { ...passedCheck.data, passed: false, problems: ["no hand"] },
    } as never);

    vi.mocked(generateImageScene).mockResolvedValue({
      data: sceneFor(`a hand with a small cut ${randomUUID()}`),
    } as never);

    vi.mocked(generateLessonImage).mockResolvedValue({
      data: { image: { mediaType: "image/webp", uint8Array: BLANK_IMAGE } },
      prompt: "test prompt",
      provenance: imageProvenance,
    } as never);

    const run = await start(pictureChecksWorkflow, [{ assetIds: [asset.id] }]);

    await expect(run.returnValue).resolves.toStrictEqual({ passed: 0, removed: 1, replaced: 0 });
    expect(generateLessonImage).toHaveBeenCalledTimes(4);

    await expect(
      db.query.mediaAssets.findFirst({ where: { id: asset.id } }),
    ).resolves.toBeUndefined();
  });

  it.each([
    [
      "fails its own check",
      async () => ({ data: { ...passedCheck.data, passed: false, problems: ["still no hand"] } }),
    ],
    [
      "has a check that runs out of retries",
      async () => {
        throw new Error("Gateway unavailable");
      },
    ],
  ])(
    "takes a rejected picture out of use and deletes its redraw when the redraw %s",
    async (_, recheck) => {
      const asset = await mediaAssetFixture({
        checkOwedAt: new Date(),
        scene: sceneFor(`a skin section ${randomUUID()}`),
        url: `${STORED}${randomUUID()}.webp`,
      });

      serveStoredPictures();

      vi.mocked(checkLessonImage)
        .mockResolvedValueOnce({
          data: { ...passedCheck.data, passed: false, problems: ["no hand"] },
        } as never)
        .mockImplementation(recheck as never);

      vi.mocked(generateImageScene).mockResolvedValue({
        data: sceneFor(`a hand with a small cut ${randomUUID()}`),
      } as never);

      vi.mocked(generateLessonImage).mockResolvedValue({
        data: { image: { mediaType: "image/webp", uint8Array: TEST_IMAGE } },
        prompt: "test prompt",
        provenance: imageProvenance,
      } as never);

      const redrawUrl = `${STORED}${randomUUID()}-redraw.webp`;
      vi.mocked(uploadImage).mockResolvedValue({ data: redrawUrl, error: null });

      const run = await start(pictureChecksWorkflow, [{ assetIds: [asset.id] }]);

      await expect(run.returnValue).resolves.toStrictEqual({ passed: 0, removed: 1, replaced: 0 });
      expect(del).toHaveBeenCalledExactlyOnceWith(redrawUrl);

      await expect(
        db.query.mediaAssets.findFirst({ where: { id: asset.id } }),
      ).resolves.toBeUndefined();
    },
  );

  it("checks a picture once when a second run asks while the first still is, and the second waits for it", async () => {
    const asset = await mediaAssetFixture({
      checkOwedAt: new Date(),
      scene: sceneFor(`a skin section ${randomUUID()}`),
      url: `${STORED}${randomUUID()}.webp`,
    });

    serveStoredPictures();
    const checking = Promise.withResolvers<null>();
    const release = Promise.withResolvers<null>();

    vi.mocked(checkLessonImage).mockImplementation(async () => {
      checking.resolve(null);
      await release.promise;
      return passedCheck as never;
    });

    const first = await start(pictureChecksWorkflow, [{ assetIds: [asset.id] }]);
    await checking.promise;
    const second = await start(pictureChecksWorkflow, [{ assetIds: [asset.id] }]);

    const sleepId = await waitForSleep(second);

    release.resolve(null);

    await expect(first.returnValue).resolves.toStrictEqual({ passed: 1, removed: 0, replaced: 0 });

    await getRun(second.runId).wakeUp({ correlationIds: [sleepId] });

    await expect(second.returnValue).resolves.toStrictEqual({ passed: 0, removed: 0, replaced: 0 });
    expect(checkLessonImage).toHaveBeenCalledOnce();
  });

  it("records a check that failed after its retries and checks the picture again in a later run", async () => {
    const sent = recordFailureReports();

    const asset = await mediaAssetFixture({
      checkOwedAt: new Date(),
      scene: sceneFor(`a skin section ${randomUUID()}`),
      url: `${STORED}${randomUUID()}.webp`,
    });

    serveStoredPictures();
    vi.mocked(checkLessonImage).mockRejectedValue(new Error("Gateway unavailable"));

    const failed = await start(pictureChecksWorkflow, [{ assetIds: [asset.id] }]);

    await expect(failed.returnValue).resolves.toStrictEqual({ passed: 0, removed: 0, replaced: 0 });
    expect(sent).toStrictEqual([]);

    await expect(
      db.query.mediaAssets.findFirst({ where: { id: asset.id } }).then(foundRow),
    ).resolves.toMatchObject({ checkFailures: 1, checkOwedAt: expect.any(Date) });

    vi.mocked(checkLessonImage).mockResolvedValue(passedCheck as never);
    const later = await start(pictureChecksWorkflow, [{ assetIds: [asset.id] }]);

    await expect(later.returnValue).resolves.toStrictEqual({ passed: 1, removed: 0, replaced: 0 });

    await expect(
      db.query.mediaAssets.findFirst({ where: { id: asset.id } }).then(foundRow),
    ).resolves.toMatchObject({ checkFailures: 1, checkOwedAt: null });
  });

  it("reports a check that couldn't read what the picture owes, which no failure count records", async () => {
    const sent = recordFailureReports();
    const failure = new Error("Database unavailable");

    const asset = await mediaAssetFixture({
      checkOwedAt: new Date(),
      scene: sceneFor(`a skin section ${randomUUID()}`),
      url: `${STORED}${randomUUID()}.webp`,
    });

    vi.mocked(findOwedMediaCheck).mockRejectedValue(failure);

    const run = await start(pictureChecksWorkflow, [{ assetIds: [asset.id] }]);

    await expect(run.returnValue).resolves.toStrictEqual({ passed: 0, removed: 0, replaced: 0 });
    expect(checkLessonImage).not.toHaveBeenCalled();

    expect(sent).toMatchObject([
      {
        error: { message: expect.stringContaining(failure.message) },
        key: "pictureChecks",
        operation: "Workflow branch failed",
      },
    ]);
  });

  it("checks no picture that owes no check or whose checks kept failing", async () => {
    const [checked, failing] = await Promise.all([
      mediaAssetFixture({ checkOwedAt: null, scene: sceneFor(`a map ${randomUUID()}`) }),
      mediaAssetFixture({
        checkFailures: 3,
        checkOwedAt: new Date(),
        scene: sceneFor(`a cell ${randomUUID()}`),
      }),
    ]);

    const run = await start(pictureChecksWorkflow, [{ assetIds: [checked.id, failing.id] }]);

    await expect(run.returnValue).resolves.toStrictEqual({ passed: 0, removed: 0, replaced: 0 });
    expect(checkLessonImage).not.toHaveBeenCalled();
  });
});
