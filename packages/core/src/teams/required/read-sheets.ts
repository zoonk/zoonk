import { db, foundRow } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import {
  PRINTED,
  getCertificateFields,
  listMissingFields,
} from "../../requirements/certificate-fields";
import { listTaught } from "../../requirements/taught";
import { defineTeamsRead } from "../access/define-teams-capability";
import { systemDb } from "../access/system-db";
import { notThere } from "../access/teams-answer";
import { nameLaw } from "../work/_utils/kept-law";
import { leastSeconds } from "../work/_utils/list-needs";
import { type OpenWork, findLastDay, readOpenWorks } from "../work/_utils/open-works";
import { readWhatsLeft } from "./_utils/read-whats-left";
import { readCompanyPart } from "./company-part";
import { findLaw } from "./law-reader";

const SECONDS_PER_MINUTE = 60;

const MOST = 200;

const sheetSchema = z.object({
  at: z.string().nullable(),
  by: z.string().nullable(),
  day: z.iso.date(),
  jobTitle: z.string().nullable(),
  language: z.string().nullable(),
  minutes: z.int().nullable(),
  /** What its law wants on it and nobody said, so it isn't one to sign yet. */
  missing: z.array(z.enum(PRINTED)),
  name: z.string(),
  number: z.string().nullable(),
  passed: z.boolean(),
  qualification: z.string().nullable(),
  /** What it says they were taught: only what the law asks of them there. */
  taught: z.array(z.record(z.string(), z.string())),
  workId: uuidSchema(),
});

function toSheet(open: OpenWork) {
  const { card, company, isFirstTime, reader, today, work } = open;
  const least = leastSeconds({ card, isFirstTime, reader });

  const how = { class: work.taughtOn !== null, lessons: open.parts.length > 0 };

  const inClass = open.parts.length === 0 ? work.plannedMinutes : null;

  const minutes =
    inClass ?? (least === null ? work.plannedMinutes : Math.round(least / SECONDS_PER_MINUTE));

  const lead = readCompanyPart(work.training ?? { companyFacts: null }).technicalLead;

  const taught = {
    at: work.taughtAt ?? company.city,
    by: work.taughtBy ?? lead?.name ?? null,
    qualification: work.taughtBy ? work.taughtQualification : (lead?.qualification ?? null),
  };

  const { jobTitle } = work;

  return {
    ...taught,
    day: toIsoDay(findLastDay(open) ?? today),
    jobTitle,
    language: work.language,
    minutes,
    missing: listMissingFields(getCertificateFields(card, reader), { jobTitle, minutes, taught }),
    name: work.person.name,
    number: work.person.number,
    passed: work.result === "passed",
    taught: card ? listTaught(card, { how, reader }).map(({ words }) => words) : [],
    workId: work.id,
  };
}

/**
 * Only for works that are over but for the signatures, so none is ever printed before everything else is
 * done.
 */
export const readSheets = defineTeamsRead({
  input: z.strictObject({ trainingId: uuidSchema() }),
  name: "readSheets",
  needs: "leads",
  output: z.object({
    company: z.string(),
    /** By the name its own page has there. */
    law: z.string().nullable(),
    sheets: z.array(sheetSchema),
    technicalLead: z.object({ name: z.string(), qualification: z.string() }).nullable(),
    title: z.string(),
  }),
  reach: "people",
  run: async ({ actor, db: client, now }, { trainingId }) => {
    const { organizationId } = actor;

    const [organization, company, training, left] = await Promise.all([
      client.organization.read(),
      client.query.teamsCompanies.findFirst().then(foundRow),
      client.query.teamsTrainings.findFirst({ where: { id: trainingId } }),
      readWhatsLeft(client, { now, organizationId, trainings: { id: trainingId } }),
    ]);

    if (!training) {
      return notThere();
    }

    const workIds = [...left]
      .flatMap(([workId, what]) => (what === "sheet" ? [workId] : []))
      .slice(0, MOST);

    const works = await readOpenWorks(systemDb(db, organizationId), { now, tx: db, workIds });
    const law = findLaw(company, training);

    return {
      company: organization.name,
      law: law && (nameLaw(law.card, law.reader)?.name ?? null),
      sheets: works
        .map((work) => toSheet(work))
        .toSorted((one, two) => one.name.localeCompare(two.name)),
      technicalLead: readCompanyPart(training).technicalLead ?? null,
      title: training.title,
    };
  },
  tool: false,
});
