import "server-only";
import { db, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type PlayableLibraryLesson } from "../../lesson-player/playable-lesson";
import { defineOwnRead } from "../access/define-teams-capability";
import { matching } from "../access/matching";
import { notThere } from "../access/teams-answer";
import { loadToPlay, showGivenLesson } from "./_utils/given-content";
import { readAnswers } from "./_utils/own-part";
import { getGivenId, isStrict, openGivenLesson } from "./given";
import { type OwnRun, toOwnRun } from "./own-run";

export const seeLesson = defineOwnRead({
  input: z.strictObject({ givenId: uuidSchema(), lessonId: uuidSchema() }),
  name: "seeLesson",
  output: z.object({
    courseTitle: z.string(),
    givenId: uuidSchema(),
    isCheck: z.boolean(),
    isHelpOn: z.boolean(),
    isStrict: z.boolean(),
    learnerId: uuidSchema(),
    lesson: z.custom<PlayableLibraryLesson>(),
    round: z.int(),
    run: z.custom<OwnRun>().nullable(),
    saved: z.boolean(),
    situationId: uuidSchema().nullable(),
    version: z.int(),
  }),
  run: async ({ actor, db: database }, { givenId, lessonId }) => {
    const { organizationId, userId } = actor;
    const scope = { client: db, db: database, organizationId };

    const [opened, company] = await Promise.all([
      openGivenLesson(scope, { givenId, lessonId, version: null }),
      database.query.teamsCompanies.findFirst(),
    ]);

    const version = opened?.lesson.version ?? null;
    const loaded = version === null ? null : await loadToPlay({ lessonId, version });

    if (!opened || !loaded || version === null) {
      return notThere();
    }

    const { lesson, round, training } = opened;

    const saved = await database.$count(
      tables.teamsSavedLessons,
      matching.teamsSavedLessons({ lessonId, trainingId: training.id }),
    );

    const { part } = lesson;

    return {
      courseTitle: opened.title,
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
        part &&
        (await toOwnRun({ held: { answers: await readAnswers(database, part), part }, loaded })),
      saved: saved > 0,
      situationId: training.situationId,
      version,
    };
  },
});
