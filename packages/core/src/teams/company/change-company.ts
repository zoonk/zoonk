import { z } from "zod";
import {
  type HistoryFields,
  defineTeamsChange,
  defineTeamsRead,
} from "../access/define-teams-capability";
import { readPlacedCompany } from "../required/law-facts";
import { companyFactsSchema } from "./company-facts";

const MAX_WORDS = 50;
const MAX_WORD = 60;

const wordsSchema = z.array(z.string().trim().min(1).max(MAX_WORD)).max(MAX_WORDS);

/** Everything about the company that whoever runs it may change, and how it talks. */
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
    const [company, look] = await Promise.all([readPlacedCompany(db), db.organization.read()]);
    return { ...company, ...look, size: company.headcount };
  },
  tool: false,
});

type Sent = Partial<z.output<typeof settingsSchema>>;

function pick(sent: Sent, from: Record<string, unknown>): HistoryFields {
  const saved = settingsSchema.partial().loose().parse(from);

  return Object.fromEntries(
    Object.keys(sent).map((key) => [key, z.json().parse(Reflect.get(saved, key) ?? null)]),
  );
}

/** Any of its settings, one or several at a time. What isn't sent stays. */
export const changeCompanySettings = defineTeamsChange({
  input: settingsSchema.partial(),
  name: "changeCompanySettings",
  needs: "runs",
  output: z.object({ saved: z.literal(true) }),
  reach: "company",
  run: async ({ db }, sent) => {
    const [company, look] = await Promise.all([
      db.teamsCompany.findFirstOrThrow(),
      db.organization.read(),
    ]);

    const { name, ...changes } = sent;

    if (name !== undefined) {
      await db.organization.change({ name });
    }

    if (Object.keys(changes).length > 0) {
      await db.teamsCompany.updateMany({ data: changes, where: {} });
    }

    return {
      after: pick(sent, sent),
      before: pick(sent, { ...company, ...look }),
      output: { saved: true as const },
    };
  },
  tool: false,
});
