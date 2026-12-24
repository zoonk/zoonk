import { prisma } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type LawCard } from "../../requirements/requirement-contract";
import { defineTeamsRead } from "../access/define-teams-capability";
import { systemDb } from "../access/system-db";
import { notThere } from "../access/teams-answer";
import { leastSeconds } from "../work/_utils/list-needs";
import { type OpenWork, findLastDay, readOpenWorks } from "../work/_utils/open-works";
import { readWhatsLeft } from "./_utils/read-whats-left";
import { toIsoDay } from "./_utils/today";
import { readCompanyPart } from "./company-part";

const SECONDS_PER_MINUTE = 60;

/** More than this at once is a company that prints them in lots. */
const MOST = 200;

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

function toSheet(open: OpenWork) {
  const { card, company, facts, isFirstTime, today, work } = open;
  const least = leastSeconds({ card, facts, isFirstTime });

  return {
    at: work.taughtAt ?? company.city,
    by: work.taughtBy,
    day: toIsoDay(findLastDay(open) ?? today),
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

    const left = await readWhatsLeft({
      now,
      organizationId,
      personIds: people.map(({ personId }) => personId),
      trainingIds: [trainingId],
    });

    const workIds = [...left]
      .flatMap(([workId, what]) => (what === "sheet" ? [workId] : []))
      .slice(0, MOST);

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
