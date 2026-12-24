import { createHash } from "node:crypto";
import { type PracticePage, practicePageSchema } from "@zoonk/ai/tasks/practice/practice-page";
import { getBillCurrency } from "@zoonk/company-prices/bill-currencies";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type CompanyDb } from "../teams/access/company-db";
import { defineTeamsChange, defineTeamsRead } from "../teams/access/define-teams-capability";
import { notThere, refuse } from "../teams/access/teams-answer";
import { READY_SITUATIONS, getReadyPage } from "./ready/ready-situations";
import { practiceTestSchema } from "./self-test";

const channelSchema = z.enum(["phone", "chat"]);

/** Every word of the page in one order, so a test says which page it was made with. */
export function hashPage(page: PracticePage): string {
  return createHash("sha256")
    .update(JSON.stringify(practicePageSchema.parse(page)))
    .digest("hex");
}

export type Tested = { readyId: string | null; test: unknown; testedHash: string | null };

/** How this very page's own test went. Null when it was another one. */
export function readTest({ page, test, testedHash }: Tested & { page: PracticePage }) {
  return testedHash === hashPage(page) ? (practiceTestSchema.safeParse(test).data ?? null) : null;
}

/** Whether people may practice this page: it passed its own test, or it's one of ours as we wrote it. */
export function hasPassed({ page, ...tested }: Tested & { page: PracticePage }): boolean {
  const ready = READY_SITUATIONS.find(({ id }) => id === tested.readyId);

  const ours = ready ? [ready.page, getReadyPage(ready, "pt").page] : [];

  return (
    ours.some((written) => hashPage(written) === hashPage(page)) ||
    readTest({ ...tested, page })?.problems.length === 0
  );
}

/** What the page needs to say about what one costs: the company's currency, and what it left on. */
const costsSchema = z.object({ callsOn: z.boolean(), chatsOn: z.boolean(), currency: z.string() });

async function readCosts(db: CompanyDb): Promise<z.output<typeof costsSchema>> {
  const { callsOn, chatsOn, country, currency } = await db.teamsCompany.findFirstOrThrow();
  return { callsOn, chatsOn, currency: currency ?? getBillCurrency(country) };
}

/**
 * What a company wants its people ready for, and what of ours it doesn't use yet. How many practiced each is
 * `seeTeamPractice`'s to say: whoever only writes sees nobody's record.
 */
export const listSituations = defineTeamsRead({
  input: z.strictObject({}),
  name: "listSituations",
  needs: "writes",
  output: z.object({
    costs: costsSchema,
    ready: z.array(z.object({ id: z.string(), title: z.string() })),
    yours: z.array(z.object({ id: uuidSchema(), isDraft: z.boolean(), title: z.string() })),
  }),
  reach: "company",
  run: async ({ db }) => {
    const [costs, situations, { languages }] = await Promise.all([
      readCosts(db),
      db.teamsSituation.findMany({ orderBy: { createdAt: "desc" } }),
      db.teamsCompany.findFirstOrThrow({ select: { languages: true } }),
    ]);

    const used = new Set(situations.map(({ readyId }) => readyId));

    return {
      costs,
      ready: READY_SITUATIONS.filter(({ id }) => !used.has(id)).map((ready) => ({
        id: ready.id,
        title: getReadyPage(ready, languages[0]).page.title,
      })),
      yours: situations.map(({ id, state, title }) => ({ id, isDraft: state !== "ready", title })),
    };
  },
  tool: true,
});

/** One of ours, copied once in the company's own language. */
export async function copyReady(db: CompanyDb, readyId: string) {
  const ready = READY_SITUATIONS.find(({ id }) => id === readyId);

  if (!ready) {
    return null;
  }

  const { languages } = await db.teamsCompany.findFirstOrThrow({ select: { languages: true } });
  const { language, page } = getReadyPage(ready, languages[0]);
  const earlier = await db.teamsSituation.findFirst({ where: { readyId } });

  return (
    earlier ??
    db.teamsSituation.create({
      data: {
        channels: [...ready.channels],
        language,
        page,
        readyId,
        state: "ready",
        title: page.title,
      },
    })
  );
}

/** Copies one of ours, which the company can then make its own. Asked twice, there's one. */
export const addReadySituation = defineTeamsChange({
  input: z.strictObject({ readyId: z.string() }),
  name: "addReadySituation",
  needs: "writes",
  output: z.object({ situationId: uuidSchema() }),
  reach: "company",
  run: async ({ db }, { readyId }) => {
    const added = await copyReady(db, readyId);

    if (!added) {
      return notThere();
    }

    return {
      aboutId: added.id,
      after: { title: added.title },
      before: null,
      output: { situationId: added.id },
    };
  },
  tool: false,
});

/** The page about the other person, whole, for whoever writes it. */
export const seeSituationPage = defineTeamsRead({
  input: z.strictObject({ situationId: uuidSchema() }),
  name: "seeSituationPage",
  needs: "writes",
  output: z.object({
    channels: z.array(channelSchema),
    costs: costsSchema,
    id: uuidSchema(),
    isOpen: z.boolean(),
    /** Only a tested page can be given: another one has to play itself again. */
    isTested: z.boolean(),
    language: z.string(),
    page: practicePageSchema,
    test: practiceTestSchema.nullable(),
    today: z.date(),
  }),
  reach: "company",
  run: async ({ db, now }, { situationId }) => {
    const situation = await db.teamsSituation.findFirst({ where: { id: situationId } });

    if (!situation) {
      return notThere();
    }

    const { channels, id, isOpen, language } = situation;
    const { timeZone } = await db.teamsCompany.findFirstOrThrow({ select: { timeZone: true } });
    const page = practicePageSchema.parse(situation.page);

    return {
      channels: channels.filter((channel) => channel !== "colleague"),
      costs: await readCosts(db),
      id,
      isOpen,
      isTested: hasPassed({ ...situation, page }),
      language,
      page,
      test: readTest({ ...situation, page }),
      today: getDateInTimeZone({ date: now, timeZone }),
    };
  },
  tool: false,
});

/**
 * Saves the page as somebody edited it. Nobody practices one that isn't tested: it's a draft again until it
 * passes, and then it's back wherever it was. Whoever is in a practice goes on with the page it started with.
 */
export const saveSituationPage = defineTeamsChange({
  input: z.strictObject({
    channels: z.array(channelSchema).min(1),
    page: practicePageSchema,
    situationId: uuidSchema(),
  }),
  name: "saveSituationPage",
  needs: "writes",
  output: z.object({ situationId: uuidSchema() }),
  reach: "company",
  run: async ({ db }, { channels, page, situationId }) => {
    const before = await db.teamsSituation.findFirst({ where: { id: situationId } });

    if (!before) {
      return notThere();
    }

    await db.teamsSituation.updateMany({
      data: {
        channels,
        page,
        state: hasPassed({ ...before, page }) ? "ready" : "draft",
        title: page.title,
      },
      where: { id: situationId },
    });

    return {
      aboutId: situationId,
      after: { channels, title: page.title },
      before: { channels: before.channels, title: before.title },
      output: { situationId },
    };
  },
  tool: false,
});

/** Lets anybody at the company find it in Practice, or takes it off that list. */
export const openSituation = defineTeamsChange({
  input: z.strictObject({ isOpen: z.boolean(), situationId: uuidSchema() }),
  name: "openSituation",
  needs: "writes",
  output: z.object({ isOpen: z.boolean() }),
  reach: "company",
  run: async ({ db }, { isOpen, situationId }) => {
    const situation = await db.teamsSituation.findFirst({ where: { id: situationId } });

    if (!situation) {
      return notThere();
    }

    const page = practicePageSchema.parse(situation.page);

    if (isOpen && !hasPassed({ ...situation, page })) {
      return refuse("notTested");
    }

    await db.teamsSituation.updateMany({
      data: { isOpen, ...(isOpen && { state: "ready" }) },
      where: { id: situationId },
    });

    return {
      aboutId: situationId,
      after: { isOpen },
      before: { isOpen: situation.isOpen },
      output: { isOpen },
    };
  },
  tool: false,
});
