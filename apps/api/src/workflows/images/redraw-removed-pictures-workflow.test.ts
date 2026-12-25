import { randomUUID } from "node:crypto";
import { checkLessonImage } from "@zoonk/ai/tasks/images/image-check";
import { generateImageScene } from "@zoonk/ai/tasks/images/image-scene";
import { generateLessonImage } from "@zoonk/ai/tasks/images/lesson-image";
import { uploadImage } from "@zoonk/core/images/upload-image";
import { db, foundRow } from "@zoonk/db";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TEST_IMAGE, imageProvenance, passedCheck, sceneFor } from "./_test-utils/image-results";
import { redrawRemovedPicturesWorkflow } from "./redraw-removed-pictures-workflow";

function lostScreen({ lessonId, position }: { lessonId: string; position: number }) {
  const prompt = `kite ${randomUUID()}`;

  return libraryStepFixture({
    content: { image: { alt: `A drawing of a ${prompt}`, prompt }, text: "One idea." },
    lessonId,
    pictureRemovedAt: new Date(Date.now() - 3 * MS_PER_DAY),
    position,
  });
}

describe(redrawRemovedPicturesWorkflow, () => {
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

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(TEST_IMAGE, { headers: { "content-type": "image/webp" } })),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("draws only the screens the sweep listed, and a second run on the same list draws nothing", async () => {
    const lesson = await libraryLessonFixture();

    const [listed, unlisted] = await Promise.all([
      lostScreen({ lessonId: lesson.id, position: 0 }),
      lostScreen({ lessonId: lesson.id, position: 1 }),
    ]);

    const input = {
      analytics: { contentScope: "shared" as const },
      lessonId: lesson.id,
      stepIds: [listed.id],
    };

    vi.mocked(generateLessonImage).mockClear();

    await expect(redrawRemovedPicturesWorkflow(input)).resolves.toStrictEqual({ claimed: 1 });
    await expect(redrawRemovedPicturesWorkflow(input)).resolves.toStrictEqual({ claimed: 0 });

    expect(generateLessonImage).toHaveBeenCalledOnce();

    await expect(
      db.query.steps.findMany({
        columns: { mediaAssetId: true, pictureRedraws: true, pictureRemovedAt: true },
        orderBy: { position: "asc" },
        where: { lessonId: lesson.id },
      }),
    ).resolves.toStrictEqual([
      { mediaAssetId: expect.any(String), pictureRedraws: 1, pictureRemovedAt: null },
      { mediaAssetId: null, pictureRedraws: 0, pictureRemovedAt: unlisted.pictureRemovedAt },
    ]);
  });

  it("marks a listed screen again when its drawing fails, so the next sweep tries it", async () => {
    const lesson = await libraryLessonFixture();
    const step = await lostScreen({ lessonId: lesson.id, position: 0 });
    vi.mocked(generateLessonImage).mockRejectedValue(new Error("Every image model is down"));

    await redrawRemovedPicturesWorkflow({
      analytics: { contentScope: "shared" },
      lessonId: lesson.id,
      stepIds: [step.id],
    });

    await expect(
      db.query.steps
        .findFirst({
          columns: { mediaAssetId: true, pictureRedraws: true, pictureRemovedAt: true },
          where: { id: step.id },
        })
        .then(foundRow),
    ).resolves.toStrictEqual({
      mediaAssetId: null,
      pictureRedraws: 1,
      pictureRemovedAt: expect.any(Date),
    });
  });
});
