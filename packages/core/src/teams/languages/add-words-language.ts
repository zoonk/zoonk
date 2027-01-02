import { randomUUID } from "node:crypto";
import { type TeamsTraining, type TransactionClient, eq, foundRow, tables } from "@zoonk/db";
import { DEFAULT_LOCALE, SUPPORTED_LOCALES, type SupportedLocale } from "@zoonk/utils/locale";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { defineTeamsChange } from "../access/define-teams-capability";
import { refuse } from "../access/teams-answer";
import { hasLivePlan } from "../has-live-plan";
import { type CompanyPart, findIn, readCompanyPart } from "../required/company-part";
import { lockKeptTraining } from "../trainings/lock-training";
import { holdCourse } from "../writing/hold-writing";
import { getWordsState } from "./words-gap";

type InAnother = NonNullable<CompanyPart["inOthers"][SupportedLocale]>;

/** What `TeamsTraining.companyFacts` holds once this is said in that language. */
export function addInAnother(
  training: Pick<TeamsTraining, "companyFacts">,
  { language, said }: { language: SupportedLocale; said: Partial<InAnother> },
): CompanyPart {
  const part = readCompanyPart(training);
  const before = findIn(training, language) ?? { askedAt: null, policy: null, words: null };
  return { ...part, inOthers: { ...part.inOthers, [language]: { ...before, ...said } } };
}

async function oweWriting(
  tx: TransactionClient,
  {
    language,
    now,
    organizationId,
    trainingId,
    userId,
  }: {
    language: SupportedLocale;
    now: Date;
    organizationId: string;
    trainingId: string;
    userId: string;
  },
) {
  const requestId = randomUUID();

  const held = await holdCourse(tx, {
    courseId: `words:${trainingId}:${language}`,
    now,
    payer: { kind: "company", organizationId },
    requestId,
  });

  if (held.status !== "held") {
    return held;
  }

  await oweFollowUps({
    db: tx,
    followUps: [
      {
        input: {
          holdId: held.holdId,
          job: "writeWords",
          language,
          organizationId,
          requestId,
          trainingId,
        },
        kind: "teams",
      },
    ],
    userId,
  });

  return held;
}

/**
 * What the company wrote for its people about a course, its policy too, for whoever reads another language. They have the
 * company's own until it's there. Asked for twice while it's written, it's written once.
 */
export const addWordsLanguage = defineTeamsChange({
  input: z.strictObject({ language: z.enum(SUPPORTED_LOCALES), trainingId: uuidSchema() }),
  name: "addWordsLanguage",
  needs: "writes",
  output: z.object({ state: z.enum(["missing", "onItsWay", "ready"]) }),
  reach: "company",
  run: async ({ actor: { organizationId, userId }, db, now, tx }, { language, trainingId }) => {
    const training = await lockKeptTraining(tx, { organizationId, trainingId });

    const [{ languages }, policy] = await Promise.all([
      db.query.teamsCompanies.findFirst({ columns: { languages: true } }).then(foundRow),
      training.policyHash
        ? db.query.teamsTexts.findFirst({ where: { hash: training.policyHash } })
        : null,
    ]);

    const state = getWordsState(
      { ...training, policy: policy ?? null },
      { language, main: languages[0] ?? DEFAULT_LOCALE, now },
    );

    if (state !== "missing") {
      return {
        aboutId: trainingId,
        after: { language },
        before: null,
        isRepeat: true,
        output: { state },
      };
    }

    if (!(await hasLivePlan(organizationId, { db: tx, now }))) {
      return refuse("noPlan");
    }

    const owed = await oweWriting(tx, { language, now, organizationId, trainingId, userId });

    if (owed.status !== "held") {
      return refuse(owed.status);
    }

    await db
      .update(tables.teamsTrainings)
      .set({
        companyFacts: addInAnother(training, { language, said: { askedAt: now.toISOString() } }),
      })
      .where(eq(tables.teamsTrainings.id, trainingId));

    return {
      aboutId: trainingId,
      after: { language },
      before: null,
      output: { state: "onItsWay" as const },
    };
  },
  tool: false,
});
