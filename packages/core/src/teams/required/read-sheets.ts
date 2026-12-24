import { prisma } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type LawCard } from "../../requirements/requirement-contract";
import { defineTeamsRead } from "../access/define-teams-capability";
import { systemDb } from "../access/system-db";
import { notThere } from "../access/teams-answer";
import { leastSeconds } from "../work/_utils/list-needs";
import { type OpenWork, readOpenWorks } from "../work/_utils/open-works";
import { getCompanyDay, toIsoDay } from "./_utils/today";
import { listWaitingSheets } from "./_utils/waiting-sheets";
import { readCompanyPart } from "./company-part";

const SECONDS_PER_MINUTE = 60;

const sheetSchema = z.object({
  /** The workplace, or the company's own city for lessons taken on a screen. */
  at: z.string().nullable(),
  /** Who taught it, for whoever was in a room. */
  by: z.string().nullable(),
  day: z.iso.date(),
  /** The language the lessons were in. */
  language: z.string().nullable(),
  minutes: z.int().nullable(),
  name: z.string(),
  number: z.string().nullable(),
  passed: z.boolean(),
  workId: uuidSchema(),
});

/** Every line of the card that isn't the company's own to do: what a certificate says was taught. */
function listTopicIds(card: LawCard | null): string[] {
  return (card?.asks ?? []).flatMap(({ by, id }) => (by === "company" ? [] : [id]));
}

function toSheet({ card, company, facts, isFirstTime, parts, today, work }: OpenWork) {
  const least = leastSeconds({ card, facts, isFirstTime });

  const last = parts.reduce<Date | null>(
    (latest, { doneAt }) => (doneAt && (!latest || doneAt > latest) ? doneAt : latest),
    null,
  );

  return {
    at: work.taughtAt ?? company.city,
    by: work.taughtBy,
    day: toIsoDay(work.taughtOn ?? (last ? getCompanyDay(company, last) : today)),
    language: work.language,
    minutes: least === null ? work.plannedMinutes : Math.round(least / SECONDS_PER_MINUTE),
    name: work.person.name,
    number: work.person.number,
    passed: work.result === "passed",
    workId: work.id,
  };
}

/**
 * The certificates that wait to be signed on paper, by the person and by whoever answers for the training. Only
 * for works that are over but for that, so none is ever printed before everything else is done.
 */
export const readSheets = defineTeamsRead({
  input: z.strictObject({ trainingId: uuidSchema() }),
  name: "readSheets",
  needs: "leads",
  output: z.object({
    cardId: z.string().nullable(),
    company: z.string(),
    sheets: z.array(sheetSchema),
    technicalLead: z.object({ name: z.string(), qualification: z.string() }).nullable(),
    title: z.string(),
    topicIds: z.array(z.string()),
  }),
  reach: "people",
  run: async ({ actor, db, now }, { trainingId }) => {
    const { organizationId } = actor;

    const [organization, training, people] = await Promise.all([
      db.organization.read(),
      db.teamsTraining.findFirst({ where: { id: trainingId } }),
      db.teamsWork.findMany({
        select: { personId: true },
        where: { doneOn: null, kind: "training", trainingId },
      }),
    ]);

    if (!training) {
      return notThere();
    }

    const workIds = await listWaitingSheets({
      now,
      organizationId,
      personIds: people.map(({ personId }) => personId),
      trainingId,
    });

    const works = await readOpenWorks(systemDb(prisma, organizationId), { now, workIds });
    const [first] = works;

    return {
      cardId: training.cardId,
      company: organization.name,
      sheets: works
        .map((work) => toSheet(work))
        .toSorted((one, two) => one.name.localeCompare(two.name)),
      technicalLead: readCompanyPart(training).technicalLead ?? null,
      title: training.title,
      topicIds: listTopicIds(first?.card ?? null),
    };
  },
  tool: false,
});
