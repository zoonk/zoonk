import { createHash } from "node:crypto";
import { type PracticePage, practicePageSchema } from "@zoonk/ai/tasks/practice/practice-page";
import { getBillCurrency } from "@zoonk/company-prices/bill-currencies";
import { DbNull } from "@zoonk/db";
import { type TeamsRow } from "@zoonk/db/teams-models";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type CompanyDb } from "../teams/access/company-db";
import { defineTeamsChange, defineTeamsRead } from "../teams/access/define-teams-capability";
import { type SystemDb } from "../teams/access/system-db";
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

type Tested = { readyId: string | null; test: unknown; testedHash: string | null };

type Situation = TeamsRow<"TeamsSituation">;

/** The page as somebody is writing it. Until it passes its test, people have the one before. */
export function readWritten({ editedPage, page }: Pick<Situation, "editedPage" | "page">) {
  return practicePageSchema.parse(editedPage ?? page);
}

/** What a page that passed changes: people have it from now on. */
export function putInUse(page: PracticePage) {
  return { editedPage: DbNull, page, state: "ready" as const, title: page.title };
}

/** Its row, held to the end of the write, so an edit and a test that ends never undo each other. */
export async function lockSituation(
  db: Pick<SystemDb, "teamsSituation">,
  { id, now }: { id: string; now: Date },
): Promise<Situation | null> {
  await db.teamsSituation.updateMany({ data: { updatedAt: now }, where: { id } });
  return db.teamsSituation.findFirst({ where: { id } });
}

/** How this very page's own test went. Null when it was another one. */
export function readTest({ page, test, testedHash }: Tested & { page: PracticePage }) {
  return testedHash === hashPage(page) ? (practiceTestSchema.safeParse(test).data ?? null) : null;
}

/** Whether people may have this page: it passed its own test, or it's one of ours as we wrote it. */
function hasPassed({ page, ...tested }: Tested & { page: PracticePage }): boolean {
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
    /** The one people practice meanwhile, when the page being written isn't it yet. */
    inUse: practicePageSchema.nullable(),
    isOpen: z.boolean(),
    /** Whether people have this very page. Another one has to play itself first. */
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

    const { channels, editedPage, id, isOpen, language, state } = situation;
    const { timeZone } = await db.teamsCompany.findFirstOrThrow({ select: { timeZone: true } });
    const page = readWritten(situation);

    return {
      channels: channels.filter((channel) => channel !== "colleague"),
      costs: await readCosts(db),
      id,
      inUse: editedPage === null ? null : practicePageSchema.parse(situation.page),
      isOpen,
      isTested: state === "ready" && editedPage === null,
      language,
      page,
      test: readTest({ ...situation, page }),
      today: getDateInTimeZone({ date: now, timeZone }),
    };
  },
  tool: false,
});

/**
 * What somebody wrote, where it goes. A page nobody had yet is still that draft. Once people have one, theirs stays
 * as it is until the new one passes, so fixing a word never takes a practice away from anybody.
 */
function placePage({ page, situation }: { page: PracticePage; situation: Situation }) {
  if (hasPassed({ ...situation, page })) {
    return putInUse(page);
  }

  if (situation.state !== "ready") {
    return { page, title: page.title };
  }

  const isAsBefore = hashPage(practicePageSchema.parse(situation.page)) === hashPage(page);
  return { editedPage: isAsBefore ? DbNull : page };
}

/** Saves the page as somebody edited it. Whoever is in a practice goes on with the page it started with. */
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
  run: async ({ db, now }, { channels, page, situationId }) => {
    const before = await lockSituation(db, { id: situationId, now });

    if (!before) {
      return notThere();
    }

    await db.teamsSituation.updateMany({
      data: { channels, ...placePage({ page, situation: before }) },
      where: { id: situationId },
    });

    return {
      aboutId: situationId,
      after: { channels, title: page.title },
      before: { channels: before.channels, title: readWritten(before).title },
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

    if (isOpen && situation.state !== "ready") {
      return refuse("notTested");
    }

    await db.teamsSituation.updateMany({ data: { isOpen }, where: { id: situationId } });

    return {
      aboutId: situationId,
      after: { isOpen },
      before: { isOpen: situation.isOpen },
      output: { isOpen },
    };
  },
  tool: false,
});
