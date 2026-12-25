import { type TransactionClient, eq, tables } from "@zoonk/db";
import { sha256 } from "@zoonk/utils/sha256";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { isTaughtHere } from "../../requirements/course-hours";
import { type Requirement } from "../../requirements/requirement-contract";
import { findRequirement } from "../../requirements/requirements";
import { type CompanyDb } from "../access/company-db";
import { defineTeamsChange } from "../access/define-teams-capability";
import { systemDb } from "../access/system-db";
import { notThere, refuse } from "../access/teams-answer";
import { type CopiedCourse, copyCourse } from "../trainings/copy-course";
import { lockKeptTraining } from "../trainings/lock-training";
import { ZOONK_TEAMS_SLUG } from "../zoonk-company";
import { listLawLessons, readWords, toLawPointKey } from "./_utils/law-lessons";
import { listAsks } from "./_utils/list-asks";
import { readPlacedCompany, toRequirementFacts } from "./law-facts";

async function listOurCourses(
  tx: TransactionClient,
  { cardId, languages }: { cardId: string; languages: readonly string[] },
): Promise<string[]> {
  const ours = await tx.query.organizations.findFirst({
    columns: { id: true },
    where: { slug: ZOONK_TEAMS_SLUG },
  });

  const editions = ours
    ? await systemDb(tx, ours.id).query.teamsEditions.findMany({
        orderBy: { createdAt: "asc" },
        where: { readyAt: { isNotNull: true }, training: { cardId, state: "ready" } },
      })
    : [];

  const read = languages.flatMap((language) =>
    editions.filter((edition) => edition.language === language),
  );

  return (read.length > 0 ? read : editions).map(({ courseId }) => courseId);
}

/**
 * Each beside the copied lesson that teaches it. Once somebody changes that lesson the line opens again, and
 * the course waits until a person says it's still there.
 */
async function savePoints(
  db: CompanyDb,
  {
    asks,
    card,
    copy,
    trainingId,
  }: { asks: Requirement["asks"]; card: Requirement; copy: CopiedCourse; trainingId: string },
): Promise<void> {
  const { language, lessonIds } = copy;
  const lessons = listLawLessons({ card, language });

  const rows = asks.flatMap(({ by, id, words }) => {
    const at = card.lessons.findIndex(({ covers }) => covers.includes(id));
    const lessonId = lessonIds.get(lessons[at]?.identityKey ?? "");
    const said = readWords(words, language);

    return by === "lesson" && lessonId
      ? [
          {
            key: toLawPointKey(id),
            lessonId,
            state: "taught" as const,
            textHash: sha256(said),
            trainingId,
            words: said,
          },
        ]
      : [];
  });

  if (rows.length > 0) {
    await db.insert(tables.teamsPoints).values(rows);
  }
}

/**
 * The course becomes the company's own. Its dates, its people and its proof go on, and whoever began ours
 * finishes ours. A change we make later isn't in theirs, and the page says so before the press.
 */
export const changeLawCourse = defineTeamsChange({
  input: z.strictObject({ trainingId: uuidSchema() }),
  name: "changeLawCourse",
  needs: "runs",
  output: z.object({ trainingId: uuidSchema() }),
  reach: "company",
  run: async ({ actor, db, now, tx }, { trainingId }) => {
    const { organizationId, personId } = actor;
    const training = await lockKeptTraining(tx, { organizationId, trainingId });
    const card = training.cardId ? findRequirement(training.cardId) : null;

    if (!training.cardId) {
      return notThere();
    }

    // Pressed twice, the course is theirs already.
    if (training.editions.length > 0) {
      return { aboutId: trainingId, after: null, before: null, output: { trainingId } };
    }

    const company = await readPlacedCompany(db);
    const { languages } = company;
    const facts = toRequirementFacts(company);
    const courseIds = await listOurCourses(tx, { cardId: training.cardId, languages });
    const copies: CopiedCourse[] = [];

    for (const courseId of courseIds) {
      // oxlint-disable-next-line no-await-in-loop -- A transaction has one connection.
      const copy = await copyCourse(tx, { courseId, organizationId });

      if (copy) {
        copies.push(copy);
      }
    }

    const [main] = copies;

    if (!card || !main || !isTaughtHere(card, facts)) {
      return refuse("notWritten");
    }

    if (copies.length > 0) {
      await db
        .insert(tables.teamsEditions)
        .values(
          copies.map(({ courseId, language }) => ({
            courseId,
            language,
            readyAt: now,
            trainingId,
          })),
        );
    }

    const asks = listAsks(card, facts);
    await savePoints(db, { asks, card, copy: main, trainingId });

    await db
      .update(tables.teamsTrainings)
      .set({ keeperId: training.keeperId ?? personId })
      .where(eq(tables.teamsTrainings.id, trainingId));

    return {
      aboutId: trainingId,
      after: { title: training.title },
      before: null,
      output: { trainingId },
    };
  },
  tool: false,
});
