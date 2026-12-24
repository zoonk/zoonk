import { type TransactionClient } from "@zoonk/db";
import { lockCourseHome } from "@zoonk/db/course-home";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { normalizeString } from "@zoonk/utils/string";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { getAvailableCourseSlug } from "../../library/_utils/available-course-slug";
import { defineTeamsChange } from "../access/define-teams-capability";
import { notThere, refuse } from "../access/teams-answer";
import { hasLivePlan } from "../has-live-plan";
import { setCourseCountry } from "../trainings/course-country";
import { addEdition } from "../trainings/create-training";
import { findTeachableCourse } from "../trainings/find-teachable-course";
import { lockTraining } from "../trainings/lock-training";
import { requestLanguageWriting } from "../writing/request-writing";

/** What the course says is translated when it's written, so until then it goes by the first one's name. */
async function makeEmptyCourse(
  tx: TransactionClient,
  {
    from,
    id,
    language,
    organizationId,
  }: { from: string; id: string; language: string; organizationId: string },
): Promise<void> {
  await lockCourseHome({ homeId: organizationId, transaction: tx });
  const { title } = await tx.course.findUniqueOrThrow({ where: { id: from } });

  await tx.course.create({
    data: {
      id,
      isPublished: false,
      language,
      normalizedTitle: normalizeString(title),
      organizationId,
      outlineStatus: "pending",
      slug: await getAvailableCourseSlug(tx, { home: { organizationId }, language, title }),
      title,
      visibility: "private",
    },
  });
}

/**
 * Has a course somebody said yes to written in one more language, at the price the press showed. People who read
 * it get theirs once it's whole and says every rule the first one says. Until then they get the main one.
 */
export const addLanguage = defineTeamsChange({
  input: z.strictObject({
    language: z.enum(SUPPORTED_LOCALES),
    /** Made up by the page once for each press. */
    requestId: uuidSchema(),
    trainingId: uuidSchema(),
  }),
  name: "addLanguage",
  needs: "writes",
  output: z.object({ editionId: uuidSchema() }),
  reach: "company",
  run: async ({ actor, db, now, tx }, { language, requestId, trainingId }) => {
    const { organizationId, userId } = actor;
    const training = await lockTraining(tx, { organizationId, trainingId });
    const [first] = training?.editions ?? [];

    if (!training || !first || training.state === "retired") {
      return notThere();
    }

    const same = training.editions.find((edition) => edition.language === language);

    if (same?.courseId === requestId) {
      return {
        aboutId: trainingId,
        after: { language },
        before: null,
        output: { editionId: same.id },
      };
    }

    if (same) {
      return refuse("languageTaken");
    }

    if (training.state !== "ready") {
      return refuse("notReady");
    }

    const course = await findTeachableCourse(tx, { ...first, organizationId });

    if (!course?.isOwn) {
      return refuse("notOwn");
    }

    if (!(await hasLivePlan(organizationId, { db: tx, now }))) {
      return refuse("noPlan");
    }

    await makeEmptyCourse(tx, { from: first.courseId, id: requestId, language, organizationId });
    await setCourseCountry({ db, tx }, { courseId: requestId, language });
    const added = await addEdition(tx, { course: { id: requestId }, organizationId, trainingId });

    if (added.status !== "created") {
      return refuse("languageTaken");
    }

    const asked = await requestLanguageWriting(tx, {
      courseId: requestId,
      now,
      payer: { kind: "company", organizationId },
      userId,
    });

    if (asked.status !== "owed") {
      return refuse(asked.status);
    }

    return {
      aboutId: trainingId,
      after: { language },
      before: null,
      output: { editionId: added.editionId },
    };
  },
  tool: false,
});

/** Brings a language up to date with the first one, which changed since. Only the lessons that changed are written. */
export const updateLanguage = defineTeamsChange({
  input: z.strictObject({ editionId: uuidSchema(), trainingId: uuidSchema() }),
  name: "updateLanguage",
  needs: "writes",
  output: z.object({ editionId: uuidSchema() }),
  reach: "company",
  run: async ({ actor, now, tx }, { editionId, trainingId }) => {
    const { organizationId, userId } = actor;
    const training = await lockTraining(tx, { organizationId, trainingId });
    const [first, ...others] = training?.editions ?? [];
    const edition = others.find(({ id }) => id === editionId);

    if (!training || !first || !edition || training.state === "retired") {
      return notThere();
    }

    const asked = await requestLanguageWriting(tx, {
      courseId: edition.courseId,
      now,
      payer: { kind: "company", organizationId },
      userId,
    });

    if (asked.status !== "owed") {
      return refuse(asked.status);
    }

    return {
      aboutId: trainingId,
      after: { language: edition.language },
      before: null,
      output: { editionId },
    };
  },
  tool: false,
});
