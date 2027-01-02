import { foundRow, tables } from "@zoonk/db";
import { z } from "zod";
import {
  type HistoryFields,
  defineTeamsChange,
  defineTeamsRead,
} from "../access/define-teams-capability";
import { followLaws } from "../required/_utils/follow-law";
import { listWork } from "../required/law-reader";
import { pickLawsAgain } from "../required/pick-laws-again";
import { companyFactsSchema } from "./company-facts";

const MAX_WORDS = 50;
const MAX_WORD = 60;

const wordsSchema = z.array(z.string().trim().min(1).max(MAX_WORD)).max(MAX_WORDS);

const settingsSchema = companyFactsSchema.extend({
  wordsItAvoids: wordsSchema,
  wordsItUses: wordsSchema,
});

export const readCompanySettings = defineTeamsRead({
  input: z.strictObject({}),
  name: "readCompanySettings",
  needs: "runs",
  output: z.object({
    ...settingsSchema.shape,
    address: z.string(),
    country: z.string(),
    languages: z.array(z.string()),
    logo: z.string().nullable(),
    work: z.array(z.string()),
  }),
  reach: "company",
  run: async ({ db }) => {
    const [company, look] = await Promise.all([
      db.query.teamsCompanies.findFirst().then(foundRow),
      db.organization.read(),
    ]);

    return { ...company, ...look, work: listWork(company) };
  },
  tool: false,
});

/** Its time zone was set as it opened: every bill counts its days by it, the ones already sent too. */
const changesSchema = settingsSchema.omit({ timeZone: true }).partial();

type Sent = z.output<typeof changesSchema>;

function pick(sent: Sent, from: Record<string, unknown>): HistoryFields {
  const saved = settingsSchema.partial().loose().parse(from);

  return Object.fromEntries(
    Object.keys(sent).map((key) => [key, z.json().parse(Reflect.get(saved, key) ?? null)]),
  );
}

export const changeCompanySettings = defineTeamsChange({
  input: changesSchema,
  name: "changeCompanySettings",
  needs: "runs",
  output: z.object({ saved: z.literal(true) }),
  reach: "company",
  run: async ({ actor: { organizationId, userId }, db, now, tx }, sent) => {
    const [company, look] = await Promise.all([
      db.query.teamsCompanies.findFirst().then(foundRow),
      db.organization.read(),
    ]);

    const { name, ...changes } = sent;

    if (name !== undefined) {
      await db.organization.change({ name });
    }

    if (Object.keys(changes).length > 0) {
      await db.update(tables.teamsCompanies).set(changes);
      const place = { ...company, ...changes };

      if (place.country !== company.country || place.region !== company.region) {
        await pickLawsAgain(tx, { organizationId });
        await followLaws(tx, { now, organizationId, userId });
      }
    }

    return {
      after: pick(sent, sent),
      before: pick(sent, { ...company, ...look }),
      output: { saved: true as const },
    };
  },
  tool: false,
});
