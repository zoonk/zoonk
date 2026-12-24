import "server-only";
import { prisma } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import {
  type LessonPreview,
  type PreviewCheck,
  checkByCode,
  toLessonPreview,
} from "../../brands/courses/lesson-preview";
import { getLoadedPlayableLesson } from "../../lesson-player/get-playable-library-lesson";
import { defineTeamsRead } from "../access/define-teams-capability";
import { readTeams } from "../access/run-teams-capability";
import { holdsNeed } from "../access/teams-actor";
import { notThere } from "../access/teams-answer";
import { findKeeper } from "../notes/find-notes";
import { readToday } from "../people/_utils/read-today";
import { getEdition } from "../trainings/get-edition";
import { maySayStillRight } from "./say-still-right";

/** The courses this person keeps right whose day to ask came, until somebody says so. */
export const listToKeepRight = defineTeamsRead({
  input: z.strictObject({}),
  name: "listToKeepRight",
  needs: "works",
  output: z.array(z.object({ id: uuidSchema(), title: z.string() })),
  reach: "company",
  run: async ({ actor: { personId }, db, now }) => {
    const { today } = await readToday(db, now);

    return db.teamsTraining.findMany({
      orderBy: [{ title: "asc" }, { id: "asc" }],
      select: { id: true, title: true },
      where: { askKeeperOn: { lte: today }, keeperId: personId, state: "ready" },
    });
  },
  tool: false,
});

/** One course to look at again: its lessons as its people get them, and whether this person can change them. */
export const seeToKeepRight = defineTeamsRead({
  input: z.strictObject({ trainingId: uuidSchema() }),
  name: "seeToKeepRight",
  needs: "works",
  output: z.object({
    canChange: z.boolean(),
    /** Who hears what's wrong in it when this person can't change it. */
    fixer: z.string().nullable(),
    /** The day to ask came, and nobody said so yet. */
    isAsked: z.boolean(),
    lessons: z.array(z.object({ id: uuidSchema(), minutes: z.int(), title: z.string() })),
    title: z.string(),
  }),
  reach: "company",
  run: async ({ actor, db, now }, { trainingId }) => {
    const { organizationId } = actor;

    const [training, edition, { today }] = await Promise.all([
      db.teamsTraining.findFirst({ where: { id: trainingId } }),
      getEdition({ language: null, organizationId, trainingId }),
      readToday(db, now),
    ]);

    if (training?.state !== "ready" || !maySayStillRight(actor, training)) {
      return notThere();
    }

    const lessons = edition?.lessons.filter(({ isWritten }) => isWritten) ?? [];
    const canChange = holdsNeed(actor, "writes");
    const fixer = canChange ? null : await findKeeper(prisma, { keeperId: null, organizationId });

    return {
      canChange,
      fixer: fixer?.name ?? null,
      isAsked: training.askKeeperOn !== null && training.askKeeperOn <= today,
      lessons: lessons.map(({ id, minutes, title }) => ({ id, minutes, title })),
      title: training.title,
    };
  },
  tool: false,
});

type OfKept = { company: string; trainingId: string };

/** Those this person may open to say if it's still right. None for anybody else. */
async function listLessonIds({ company, trainingId }: OfKept): Promise<string[]> {
  const seen = await readTeams(seeToKeepRight, { company, input: { trainingId } });
  return seen.status === "ready" ? seen.data.lessons.map(({ id }) => id) : [];
}

/** One of its lessons whole, as people take it. Nothing is saved, and nobody becomes a learner by reading it. */
export async function openLessonToKeep({
  lessonId,
  ...kept
}: OfKept & { lessonId: string }): Promise<LessonPreview | null> {
  const lessonIds = await listLessonIds(kept);
  const loaded = lessonIds.includes(lessonId) ? await getLoadedPlayableLesson(lessonId) : null;
  return loaded && toLessonPreview({ loaded, reader: kept.trainingId });
}

/** What an answer in one of them is worth, by code alone. */
export async function checkLessonToKeep({
  answer,
  ...kept
}: OfKept & { answer: unknown }): Promise<PreviewCheck> {
  return checkByCode({
    input: answer,
    lesson: { id: { in: await listLessonIds(kept) } },
    reader: kept.trainingId,
  });
}
