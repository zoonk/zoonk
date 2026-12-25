import { randomUUID } from "node:crypto";
import { generateLessonIconImage } from "@zoonk/ai/tasks/icons/lesson-icon-image";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { languageLessonFixture, lessonIconFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { describe, expect, it, vi } from "vitest";
import { storeBlobUploads } from "../_test-utils/blob-uploads";
import { signInStaffWithPasskey } from "../_test-utils/staff-approval";
import { drawnIcon, drawnImage } from "../library/icons/_test-utils/icon-images";
import { proposeFix, rejectFix, signInProposer } from "./_test-utils/content-fix-steps";
import { produceFixIdeaIcon } from "./prepare-content-fix-media";
import { retryContentFixMedia } from "./retry-content-fix-media";

/** Icon names are lowercase English words, so a unique one is spelled in letters. */
function uniqueIconName(): string {
  const letters = randomUUID()
    .replaceAll("-", "")
    .replaceAll(/\d/gu, (digit) => "abcdefghij"[Number(digit)] ?? "a");

  return `retried ${letters}`;
}

/** A proposed fix whose only media is an idea icon that failed to draw. */
async function fixWithFailedIcon(need: {
  description: string;
  name: string;
  searchWords: string[];
}) {
  const { word } = await languageLessonFixture();
  await signInProposer();

  const fix = await proposeFix({
    changes: [{ id: word.id, model: "Word", revoice: true }],
    reason: "The clip says another word.",
  });

  const media = { key: `ideaIcon:${need.name}`, kind: "ideaIcon" as const, need };

  await db
    .update(tables.contentFixes)
    .set({ media: [{ need: media, result: "failed" }] })
    .where(eq(tables.contentFixes.id, fix.id));

  return { fix, media };
}

describe("retrying a fix's failed media", () => {
  it("draws an idea icon again, even one a fix that was rejected after its retry left failed", async () => {
    const name = uniqueIconName();
    const need = { description: "A drawing of the idea.", name, searchWords: ["idea"] };

    const icon = await lessonIconFixture({
      name,
      runId: "an earlier run",
      smallUrl: null,
      status: "failed",
      url: null,
    });

    const rejected = await fixWithFailedIcon(need);
    await signInStaffWithPasskey();

    await expect(retryContentFixMedia(rejected.fix.id)).resolves.toStrictEqual({
      retried: 1,
      status: "retried",
    });

    await rejectFix(rejected.fix.id);

    await expect(
      db.query.lessonIcons
        .findFirst({ columns: { status: true }, where: { id: icon.id } })
        .then(foundRow),
    ).resolves.toStrictEqual({ status: "failed" });

    const { fix, media } = await fixWithFailedIcon(need);
    storeBlobUploads();

    vi.mocked(generateLessonIconImage).mockResolvedValueOnce(
      drawnImage(await drawnIcon()) as never,
    );

    await expect(produceFixIdeaIcon({ fixId: fix.id, media })).resolves.toMatchObject({
      iconId: icon.id,
      kind: "ideaIcon",
    });

    expect(generateLessonIconImage).toHaveBeenCalledOnce();
  });
});
