import { desc, eq, foundRow, matching, max, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { insertLessons } from "../../content-fixes/handlers/company-outline-rows";
import { newRowIds } from "../../content-fixes/handlers/new-row-ids";
import { COMPANY_WRITER } from "../../library/courses/whole-course";
import { defineTeamsChange } from "../access/define-teams-capability";
import { notThere } from "../access/teams-answer";
import { BY_HAND } from "./find-teachable-course";
import { lockKeptCourse } from "./lock-training";
import { noteCourseChange } from "./note-course-change";

const MAX_TITLE = 80;

/**
 * An empty one at the end of a draft, for whoever has their own words. No AI writes it, and nobody can say yes
 * to the course until there's something in it.
 */
export const addLesson = defineTeamsChange({
  input: z.strictObject({
    requestId: uuidSchema(),
    title: z.string().trim().min(1).max(MAX_TITLE),
    trainingId: uuidSchema(),
  }),
  name: "addLesson",
  needs: "writes",
  output: z.object({ lessonId: uuidSchema() }),
  reach: "company",
  run: async ({ actor, now, tx }, { requestId: lessonId, title, trainingId }) => {
    const { organizationId, userId } = actor;
    const { edition, training } = await lockKeptCourse(tx, { organizationId, trainingId });
    const answer = { aboutId: trainingId, after: { title }, before: null, output: { lessonId } };

    const place = await tx.query.courseChapters.findFirst({
      orderBy: (row) => [desc(row.level), desc(row.position)],
      where: { chapter: { organizationId }, courseId: edition.courseId },
      with: { chapter: true },
    });

    if (!place?.chapter || training.state !== "draft" || training.cardId) {
      return notThere();
    }

    const { chapter } = place;

    // The same press sent again, after a line that dropped.
    const isThere =
      (await tx.$count(
        tables.lessons,
        matching.lessons({ homeChapterId: chapter.id, id: lessonId }),
      )) > 0;

    if (isThere) {
      return answer;
    }

    const [skillId] = await newRowIds(tx, 1);

    await insertLessons(tx, {
      chapterId: chapter.id,
      context: {
        copies: new Map(),
        fixId: lessonId,
        media: new Map(),
        now,
        writer: COMPANY_WRITER,
      },
      home: { ...chapter, organizationId },
      lessons: [{ description: title, id: lessonId, skillId: uuidSchema().parse(skillId), title }],
    });

    foundRow(
      await tx
        .update(tables.lessons)
        .set({ promptVersion: BY_HAND })
        .where(eq(tables.lessons.id, lessonId))
        .returning({ id: tables.lessons.id }),
    );

    const [last] = await tx
      .select({ position: max(tables.chapterLessons.position) })
      .from(tables.chapterLessons)
      .where(eq(tables.chapterLessons.chapterId, chapter.id));

    await tx
      .insert(tables.chapterLessons)
      .values({ chapterId: chapter.id, lessonId, position: (last?.position ?? -1) + 1 });

    await noteCourseChange(tx, {
      byHand: true,
      changes: [],
      deciderId: userId,
      now,
      organizationId,
      units: [{ id: lessonId, kind: "lesson" }],
    });

    return answer;
  },
  tool: false,
});
