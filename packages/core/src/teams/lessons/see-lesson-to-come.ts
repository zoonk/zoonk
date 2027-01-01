import "server-only";
import { db, foundRow } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { getLessonGenerationState } from "../../library/generation/lesson-generation-state";
import { defineOwnRead } from "../access/define-teams-capability";
import { notThere } from "../access/teams-answer";
import { openGivenLesson } from "./given";
import { findGoing } from "./write-ahead";

/** A lesson of theirs before it's written, for the page it opens on. */
export const seeLessonToCome = defineOwnRead({
  input: z.strictObject({ givenId: uuidSchema(), lessonId: uuidSchema() }),
  name: "seeLessonToCome",
  output: z.object({
    /** Their press has one of Zoonk's written, and a law's whole course. A company's own, its test included, is for whoever runs its courses. */
    canAsk: z.boolean(),
    courseTitle: z.string(),
    description: z.string(),
    isFailed: z.boolean(),
    /** On its way. When it isn't, nothing is coming until somebody asks. */
    isGoing: z.boolean(),
    isWritten: z.boolean(),
    title: z.string(),
  }),
  run: async ({ actor: { organizationId }, db: database, now }, { givenId, lessonId }) => {
    const opened = await openGivenLesson(
      { client: db, db: database, organizationId },
      { givenId, lessonId, version: null },
    );

    if (!opened) {
      return notThere();
    }

    const { isCatalog, isReady, lesson } = opened;

    const [{ description }, state, going] = await Promise.all([
      db.query.lessons
        .findFirst({ columns: { description: true }, where: { id: lessonId } })
        .then(foundRow),
      getLessonGenerationState(lessonId),
      findGoing(db, { course: opened, lessonIds: [lessonId], now, organizationId }),
    ]);

    return {
      canAsk: !isReady || (isCatalog && !lesson.isCheck),
      courseTitle: opened.title,
      description,
      isFailed: state?.status === "failed",
      isGoing: going.has(lessonId),
      isWritten: lesson.version !== null,
      title: lesson.title,
    };
  },
});
