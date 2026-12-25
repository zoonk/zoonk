import { put } from "@vercel/blob";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { describe, expect, it, vi } from "vitest";
import { storeBlobUploads } from "../_test-utils/blob-uploads";
import { companyWorld } from "../_test-utils/company-world";
import {
  drawTestImage,
  mockDrawnImages,
  testScene,
} from "../library/media/_test-utils/image-mocks";
import { drawFixPicture, storeFixPicture } from "./prepare-content-fix-media";

const need = {
  key: "picture",
  kind: "picture" as const,
  language: "en",
  request: "The green slip",
};

async function pictureFor({
  lessonId,
  organizationId,
}: {
  lessonId: string;
  organizationId: string;
}) {
  const { id: fixId } = foundRow(
    await db
      .insert(tables.contentFixes)
      .values({
        batchId: crypto.randomUUID(),
        changes: [],
        effects: [],
        media: [],
        organizationId,
        proposerClientId: "test",
        reason: "Show the slip",
        unit: "lesson",
        unitId: lessonId,
      })
      .returning(),
  );

  const scene = testScene();
  mockDrawnImages([await drawTestImage()]);
  const drawn = await drawFixPicture({ findings: [], fixId, need, scene });
  const options = vi.mocked(put).mock.lastCall?.[2];
  const { mediaAssetId } = await storeFixPicture({ drawn, fixId, need, scene });
  const asset = foundRow(await db.query.mediaAssets.findFirst({ where: { id: mediaAssetId } }));

  return {
    access: options?.access,
    organizationId: asset.organizationId,
    visibility: asset.visibility,
  };
}

describe("a picture a company adds to its lesson", () => {
  it("is stored for the team alone when the lesson is, and for everyone when it isn't", async () => {
    const { lessonId, organizationId, otherChapterLessonId } = await companyWorld();
    vi.stubEnv("PRIVATE_BLOB_STORE_ID", "store_test");
    storeBlobUploads();

    await db
      .update(tables.lessons)
      .set({ visibility: "private" })
      .where(eq(tables.lessons.id, lessonId));

    await expect(pictureFor({ lessonId, organizationId })).resolves.toStrictEqual({
      access: "private",
      organizationId,
      visibility: "private",
    });

    await expect(
      pictureFor({ lessonId: otherChapterLessonId, organizationId }),
    ).resolves.toStrictEqual({ access: "public", organizationId: null, visibility: "public" });
  });
});
