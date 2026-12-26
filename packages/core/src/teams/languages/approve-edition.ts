import { eq, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange } from "../access/define-teams-capability";
import { notThere, refuse } from "../access/teams-answer";
import { giveOut } from "../giving/give-out";
import { listGivings } from "../giving/give-what-waited";
import { changeBrief, dateLessons, forgetLost } from "../trainings/brief";
import { lockKeptTraining } from "../trainings/lock-training";
import { publishWaitingLessons } from "../trainings/publish-waiting-lessons";
import {
  type LanguagePair,
  type SaidLesson,
  findLanguagePair,
  isWhole,
  listSaidLessons,
} from "./language-pair";

/** All of a new language, its test too. Of one people have, what may not say what the first one says. */
function listToRead(pair: LanguagePair, lessons: readonly SaidLesson[]): string[] {
  const asked = lessons.filter(({ isUnsure }) => isUnsure || !pair.isGiven);
  const tests = pair.isGiven ? [] : pair.other.lessons.filter(({ isTest }) => isTest);
  return [...asked.map(({ id, version }) => version?.id ?? id), ...tests.map(({ id }) => id)];
}

/**
 * Somebody who speaks it read it, so it says what the first one says, whatever we thought it lost. The first
 * language has a yes of its own.
 */
export const approveEdition = defineTeamsChange({
  input: z.strictObject({ editionId: uuidSchema(), trainingId: uuidSchema() }),
  name: "approveEdition",
  needs: "writes",
  output: z.object({ language: z.string() }),
  reach: "company",
  run: async ({ actor: { organizationId, userId }, db, now, tx }, { editionId, trainingId }) => {
    const training = await lockKeptTraining(tx, { organizationId, trainingId });
    const edition = training.editions.find(({ id }) => id === editionId);

    if (!edition) {
      return notThere();
    }

    if (training.state !== "ready") {
      return refuse("notReady");
    }

    const { behindSince, courseId, language, readyAt } = edition;
    const pair = await findLanguagePair(tx, { courseId, organizationId, trainingId });

    if (!pair) {
      return notThere();
    }

    const lessons = await listSaidLessons(tx, pair);

    if (!isWhole(pair, lessons)) {
      return refuse("unwritten");
    }

    const read = new Set(edition.readLessonIds);

    if (listToRead(pair, lessons).some((id) => !read.has(id))) {
      return refuse("unread");
    }

    const waiting = lessons.flatMap(({ version }) => version ?? []);
    const lessonIds = lessons.map(({ id }) => id);
    await publishWaitingLessons(tx, { edition, waiting });

    await changeBrief(tx, {
      change: (brief) => ({
        asOf: dateLessons(brief, { at: now, lessonIds }),
        untold: forgetLost(brief, lessonIds),
      }),
      organizationId,
      trainingId,
    });

    await db
      .update(tables.teamsEditions)
      .set({ behindSince: null, readyAt: readyAt ?? now })
      .where(eq(tables.teamsEditions.id, editionId));

    const givings = readyAt ? [] : await listGivings(tx, { organizationId, trainingId });

    await givings.reduce<Promise<unknown>>(async (earlier, assignmentId) => {
      await earlier;
      return giveOut(tx, { assignmentId, now, organizationId, userId });
    }, Promise.resolve());

    return {
      aboutId: trainingId,
      after: { language, state: "ready" },
      before: { isBehind: behindSince !== null, state: readyAt ? "ready" : "draft" },
      output: { language },
    };
  },
  tool: false,
});
