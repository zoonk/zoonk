import { randomUUID } from "node:crypto";
import { generateLessonIconImage } from "@zoonk/ai/tasks/icons/lesson-icon-image";
import { type LessonIcon, db, foundRow, tables } from "@zoonk/db";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { lessonIconFixture, playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { describe, expect, it, vi } from "vitest";
import { storeBlobUploads } from "../_test-utils/blob-uploads";
import { drawnIcon, drawnImage } from "../library/icons/_test-utils/icon-images";
import {
  applyFix,
  proposeFix,
  proposedFix,
  revertFix,
  signInProposer,
} from "./_test-utils/content-fix-steps";
import { drawFixIcon, listPendingFixMedia, recordFixMedia } from "./prepare-content-fix-media";

const reason = "The picture doesn't show what its name says.";

/** Icon names are lowercase English words, so a unique one is spelled in letters. */
function uniqueName(word: string): string {
  return `${word} ${randomUUID().replaceAll(/[\d-]/gu, "")}`;
}

function readIcon(id: string) {
  return db.query.lessonIcons.findFirst({ where: { id } }).then(foundRow);
}

/** A lesson whose drawing keeps the icon's id, and one on a tool, which only names it. */
async function lessonsShowing({ id, name }: LessonIcon): Promise<string[]> {
  const [drawn, onTool] = await Promise.all([libraryLessonFixture(), libraryLessonFixture()]);

  await Promise.all([
    db
      .insert(tables.lessonDrawings)
      .values({
        book: {},
        generatedAt: new Date(),
        icons: { [name]: id },
        lessonId: drawn.id,
        model: "test",
        program: "",
        promptVersion: "test",
        runId: "test",
        words: {},
      }),
    libraryStepFixture({
      content: {
        drawn: { kind: "uses", rows: [{ does: "Rises", icon: name, name: "Bread" }], text: "Air" },
        text: "Air",
        title: "Where bubbles are",
      },
      lessonId: onTool.id,
    }),
  ]);

  return [drawn.id, onTool.id];
}

describe("lesson icon fixes", () => {
  it("draws an icon again from its name and tags, brings it to the lessons that show it once approved, and a revert puts the old drawing back", async () => {
    const icon = await lessonIconFixture({ name: uniqueName("bubble") });

    const { lesson } = await playableLessonFixture({
      lesson: { summary: { ideas: [{ iconId: icon.id, text: "Bread rises as bubbles grow." }] } },
      steps: ["explanation"],
    });

    const others = await lessonsShowing(icon);
    await signInProposer();

    const fix = await proposeFix({
      changes: [{ id: icon.id, model: "LessonIcon", redraw: true }],
      reason,
    });

    expect(fix.effects).toStrictEqual([
      { kind: "lessonsUpdated", lessonIds: [lesson.id, ...others].toSorted() },
    ]);

    const [need] = await listPendingFixMedia(fix.id);

    if (need?.kind !== "icon") {
      throw new Error("Expected an icon to draw");
    }

    storeBlobUploads();

    vi.mocked(generateLessonIconImage).mockResolvedValueOnce(
      drawnImage(await drawnIcon()) as never,
    );

    const drawn = await drawFixIcon(need);
    await recordFixMedia({ fixId: fix.id, key: need.key, result: drawn ?? "failed" });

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
});
