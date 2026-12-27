import { randomUUID } from "node:crypto";
import { generateLessonIconImage } from "@zoonk/ai/tasks/icons/lesson-icon-image";
import { db, foundRow } from "@zoonk/db";
import { lessonIconFixture, playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { describe, expect, it, vi } from "vitest";
import { storeBlobUploads } from "../_test-utils/blob-uploads";
import { drawnIcon, drawnImage } from "../library/icons/_test-utils/icon-images";
import {
  applyChanges,
  applyFix,
  proposeFix,
  proposedFix,
  revertFix,
  signInProposer,
} from "./_test-utils/content-fix-steps";
import { drawFixIcon, listPendingFixMedia, recordFixMedia } from "./prepare-content-fix-media";
import { proposeContentFix } from "./propose-content-fix";

const reason = "The picture doesn't show what its name says.";

/** Icon names are lowercase English words, so a unique one is spelled in letters. */
function uniqueName(word: string): string {
  return `${word} ${randomUUID().replaceAll(/[\d-]/gu, "")}`;
}

function readIcon(id: string) {
  return db.query.lessonIcons.findFirst({ where: { id } }).then(foundRow);
}

describe("lesson icon fixes", () => {
  it("draws an icon again from its name and tags, brings it to the lessons that show it once approved, and a revert puts the old drawing back", async () => {
    const icon = await lessonIconFixture({ name: uniqueName("bubble") });

    const { lesson } = await playableLessonFixture({
      lesson: { summary: { ideas: [{ iconId: icon.id, text: "Bread rises as bubbles grow." }] } },
      steps: ["explanation"],
    });

    await signInProposer();

    const fix = await proposeFix({
      changes: [{ id: icon.id, model: "LessonIcon", redraw: true }],
      reason,
    });

    expect(fix.effects).toStrictEqual([{ kind: "lessonsUpdated", lessonIds: [lesson.id] }]);

    const [need] = await listPendingFixMedia(fix.id);

    if (need?.kind !== "icon") {
      throw new Error("Expected an icon to draw");
    }

    storeBlobUploads();

    vi.mocked(generateLessonIconImage).mockResolvedValueOnce(
      drawnImage(await drawnIcon()) as never,
    );

    const drawn = await drawFixIcon(need);
    await recordFixMedia({ fixId: fix.id, key: need.key, result: drawn });

    expect(vi.mocked(generateLessonIconImage).mock.calls[0]?.[0].need).toStrictEqual({
      name: icon.name,
      searchWords: icon.tags,
    });

    await expect(readIcon(icon.id)).resolves.toMatchObject({ url: icon.url });

    await applyFix(fix.id);

    const redrawn = await readIcon(icon.id);

    expect(drawn).toMatchObject({ smallUrl: redrawn.smallUrl, url: redrawn.url });
    expect(redrawn.url).not.toBe(icon.url);

    await expect(
      db.query.followUps.findFirst({ where: { key: icon.id, kind: "updateLessonsShowing" } }),
    ).resolves.toMatchObject({ input: { id: icon.id, kind: "lessonIcon" } });

    await signInProposer();
    const undo = proposedFix(await revertFix({ fixId: fix.id, reason }));
    await applyFix(undo.id);

    await expect(readIcon(icon.id)).resolves.toMatchObject({
      name: icon.name,
      smallUrl: icon.smallUrl,
      url: icon.url,
    });
  });

  it("renames an icon whose picture is right, which frees its old name, but never to another's or while it's redrawn", async () => {
    const [wing, taken] = await Promise.all([
      lessonIconFixture({ name: uniqueName("wing") }),
      lessonIconFixture({ name: uniqueName("tail") }),
    ]);

    const rename = (name: string) => ({ id: wing.id, model: "LessonIcon", set: { name } });

    await signInProposer();

    await expect(
      proposeContentFix({ changes: [rename(taken.name)], reason }),
    ).resolves.toStrictEqual({
      message: `Another icon has this name: ${taken.id}.`,
      status: "invalid",
    });

    const name = `airplane ${wing.name}`;
    const redraw = { id: wing.id, model: "LessonIcon", redraw: true };

    await expect(
      proposeContentFix({ changes: [rename(name), redraw], reason }),
    ).resolves.toMatchObject({ status: "invalid" });

    await applyChanges([rename(name)], reason);

    await expect(readIcon(wing.id)).resolves.toMatchObject({ name, url: wing.url });
  });
});
