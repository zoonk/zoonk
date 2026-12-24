import "server-only";
import { prisma } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type PlayableLibraryLesson } from "../../lesson-player/playable-lesson";
import { defineOwnRead } from "../access/define-teams-capability";
import { notThere } from "../access/teams-answer";
import { loadToPlay, showGivenLesson } from "./_utils/given-content";
import { readAnswers } from "./_utils/own-part";
import { getGivenId, isStrict, openGivenLesson } from "./given";
import { type OwnRun, toOwnRun } from "./own-run";

/** The lesson as this person's go at it shows it, with what they've answered. It starts nothing. */
export const seeLesson = defineOwnRead({
  input: z.strictObject({ givenId: uuidSchema(), lessonId: uuidSchema() }),
  name: "seeLesson",
  output: z.object({
    courseTitle: z.string(),
    givenId: uuidSchema(),
    isCheck: z.boolean(),
    /** Whether they may ask about it. Never in a check. */
    isHelpOn: z.boolean(),
    /** A law's course or a check: nothing in it can be skipped. */
    isStrict: z.boolean(),
    learnerId: uuidSchema(),
    lesson: z.custom<PlayableLibraryLesson>(),
    round: z.int(),
    /** Null while they've only looked. */
    run: z.custom<OwnRun>().nullable(),
    /** The conversation that opens the course. */
    situationId: uuidSchema().nullable(),
    version: z.int(),
  }),
  run: async ({ actor, db }, { givenId, lessonId }) => {
    const { organizationId, userId } = actor;
    const scope = { client: prisma, db, organizationId };

    const [opened, company] = await Promise.all([
      openGivenLesson(scope, { givenId, lessonId, version: null }),
      db.teamsCompany.findFirst(),
    ]);

    const version = opened?.lesson.version ?? null;
    const loaded = version === null ? null : await loadToPlay({ lessonId, version });

    if (!opened || !loaded || version === null) {
      return notThere();
    }

    const { lesson, round, training } = opened;
    const { part } = lesson;

    return {
      courseTitle: training.title,
      givenId: getGivenId(opened),
      isCheck: lesson.isCheck,
      isHelpOn: company?.helpOn === true && !lesson.isCheck,
      isStrict: isStrict(opened),
      learnerId: userId,
      lesson: showGivenLesson({
        givenId: getGivenId(opened),
        lesson: loaded.lesson,
        round,
        userId,
      }),
      round,
      run:
        part && (await toOwnRun({ held: { answers: await readAnswers(db, part), part }, loaded })),
      situationId: training.situationId,
      version,
    };
  },
});
