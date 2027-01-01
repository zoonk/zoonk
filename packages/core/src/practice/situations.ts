import {
  type PracticePage,
  practicePageSchema,
  practicePersonSchema,
} from "@zoonk/ai/tasks/practice/practice-page";
import { getBillCurrency } from "@zoonk/company-prices/bill-currencies";
import { type TeamsSituation, desc, eq, foundRow, tables } from "@zoonk/db";
import { sha256 } from "@zoonk/utils/sha256";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { lessonIconSchema } from "../library/icons/lesson-icon-contract";
import { type CompanyDb } from "../teams/access/company-db";
import { defineTeamsChange, defineTeamsRead } from "../teams/access/define-teams-capability";
import { type Changes, type Reads } from "../teams/access/open-door";
import { notThere, refuse } from "../teams/access/teams-answer";
import { readPictures } from "../teams/pictures/read-pictures";
import { READY_SITUATIONS, getReadyPage } from "./ready/ready-situations";
import { practiceTestSchema } from "./self-test";

const channelSchema = z.enum(["phone", "chat"]);

export function hashPage(page: PracticePage): string {
  return sha256(JSON.stringify(practicePageSchema.parse(page)));
}

type Tested = { readyId: string | null; test: unknown; testedHash: string | null };

export function readWritten({ editedPage, page }: Pick<TeamsSituation, "editedPage" | "page">) {
  return practicePageSchema.parse(editedPage ?? page);
}

export function putInUse(page: PracticePage) {
  return { editedPage: null, page, state: "ready" as const, title: page.title };
}

/** Held to the end of the write, so an edit and a test that ends never undo each other. */
export async function lockSituation(
  db: Changes<"teamsSituations"> & Reads<"teamsSituations">,
  { id, now }: { id: string; now: Date },
): Promise<TeamsSituation | null> {
  await db
    .update(tables.teamsSituations)
    .set({ updatedAt: now })
    .where(eq(tables.teamsSituations.id, id));

  return db.query.teamsSituations.findFirst({ where: { id } }).then((row) => row ?? null);
}

export function readTest({ page, test, testedHash }: Tested & { page: PracticePage }) {
  return testedHash === hashPage(page) ? (practiceTestSchema.safeParse(test).data ?? null) : null;
}

function hasPassed({ page, ...tested }: Tested & { page: PracticePage }): boolean {
  const ready = READY_SITUATIONS.find(({ id }) => id === tested.readyId);

  const ours = ready ? [ready.page, getReadyPage(ready, "pt").page] : [];

  return (
    ours.some((written) => hashPage(written) === hashPage(page)) ||
    readTest({ ...tested, page })?.problems.length === 0
  );
}

const costsSchema = z.object({ callsOn: z.boolean(), chatsOn: z.boolean(), currency: z.string() });

async function readCosts(db: CompanyDb): Promise<z.output<typeof costsSchema>> {
  const { callsOn, chatsOn, country, currency } = foundRow(
    await db.query.teamsCompanies.findFirst(),
  );

  return { callsOn, chatsOn, currency: currency ?? getBillCurrency(country) };
}

const listedSchema = z.object({
  person: practicePersonSchema,
  picture: lessonIconSchema.nullable(),
  says: z.string(),
  starts: practicePageSchema.shape.starts,
  title: z.string(),
});

/** How many practiced each is `seeTeamPractice`'s to say: whoever only writes sees nobody's record. */
export const listSituations = defineTeamsRead({
  input: z.strictObject({}),
  name: "listSituations",
  needs: "writes",
  output: z.object({
    costs: costsSchema,
    ready: z.array(listedSchema.extend({ id: z.string() })),
    yours: z.array(listedSchema.extend({ id: uuidSchema(), isDraft: z.boolean() })),
  }),
  reach: "company",
  run: async ({ db }) => {
    const [costs, situations, { languages }] = await Promise.all([
      readCosts(db),
      db.query.teamsSituations.findMany({ orderBy: (row) => [desc(row.createdAt), desc(row.id)] }),
      db.query.teamsCompanies.findFirst({ columns: { languages: true } }).then(foundRow),
    ]);

    const pictureOf = await readPictures([
      ...READY_SITUATIONS.map(({ id }) => ({ readyId: id })),
      ...situations,
    ]);

    const used = new Set(situations.map(({ readyId }) => readyId));

    return {
      costs,
      ready: READY_SITUATIONS.filter(({ id }) => !used.has(id)).map((ready) => {
        const { opening, person, starts, title } = getReadyPage(ready, languages[0]).page;
        const picture = pictureOf({ readyId: ready.id });
        return { id: ready.id, person, picture, says: opening, starts, title };
      }),
      yours: situations.map((situation) => {
        const { opening, person, starts } = practicePageSchema.parse(situation.page);

        return {
          id: situation.id,
          isDraft: situation.state !== "ready",
          person,
          picture: pictureOf(situation),
          says: opening,
          starts,
          title: situation.title,
        };
      }),
    };
  },
  tool: true,
});

export async function copyReady(db: CompanyDb, readyId: string) {
  const ready = READY_SITUATIONS.find(({ id }) => id === readyId);

  if (!ready) {
    return null;
  }

  const { languages } = foundRow(
    await db.query.teamsCompanies.findFirst({ columns: { languages: true } }),
  );

  const { language, page } = getReadyPage(ready, languages[0]);
  const earlier = await db.query.teamsSituations.findFirst({ where: { readyId } });

  return (
    earlier ??
    db
      .insert(tables.teamsSituations)
      .values({
        channels: [...ready.channels],
        language,
        page,
        readyId,
        state: "ready",
        title: page.title,
      })
      .returning()
      .then(foundRow)
  );
}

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

export const seeSituationPage = defineTeamsRead({
  input: z.strictObject({ situationId: uuidSchema() }),
  name: "seeSituationPage",
  needs: "writes",
  output: z.object({
    channels: z.array(channelSchema),
    costs: costsSchema,
    id: uuidSchema(),
    inUse: practicePageSchema.nullable(),
    isOpen: z.boolean(),
    isTested: z.boolean(),
    language: z.string(),
    page: practicePageSchema,
    test: practiceTestSchema.nullable(),
    today: z.date(),
  }),
  reach: "company",
  run: async ({ db, now }, { situationId }) => {
    const situation = await db.query.teamsSituations.findFirst({ where: { id: situationId } });

    if (!situation) {
      return notThere();
    }

    const { channels, editedPage, id, isOpen, language, state } = situation;

    const { timeZone } = foundRow(
      await db.query.teamsCompanies.findFirst({ columns: { timeZone: true } }),
    );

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
 * A page nobody had yet is still a draft. Once people have one, theirs stays as it is until the new one
 * passes, so fixing a word never takes a practice away from anybody.
 */
function placePage({ page, situation }: { page: PracticePage; situation: TeamsSituation }) {
  if (hasPassed({ ...situation, page })) {
    return putInUse(page);
  }

  if (situation.state !== "ready") {
    return { page, title: page.title };
  }

  const isAsBefore = hashPage(practicePageSchema.parse(situation.page)) === hashPage(page);
  return { editedPage: isAsBefore ? null : page };
}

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

    await db
      .update(tables.teamsSituations)
      .set({ channels, ...placePage({ page, situation: before }) })
      .where(eq(tables.teamsSituations.id, situationId));

    return {
      aboutId: situationId,
      after: { channels, title: page.title },
      before: { channels: before.channels, title: readWritten(before).title },
      output: { situationId },
    };
  },
  tool: false,
});

export const openSituation = defineTeamsChange({
  input: z.strictObject({ isOpen: z.boolean(), situationId: uuidSchema() }),
  name: "openSituation",
  needs: "writes",
  output: z.object({ isOpen: z.boolean() }),
  reach: "company",
  run: async ({ db }, { isOpen, situationId }) => {
    const situation = await db.query.teamsSituations.findFirst({ where: { id: situationId } });

    if (!situation) {
      return notThere();
    }

    if (isOpen && situation.state !== "ready") {
      return refuse("notTested");
    }

    await db
      .update(tables.teamsSituations)
      .set({ isOpen })
      .where(eq(tables.teamsSituations.id, situationId));

    return {
      aboutId: situationId,
      after: { isOpen },
      before: { isOpen: situation.isOpen },
      output: { isOpen },
    };
  },
  tool: false,
});
