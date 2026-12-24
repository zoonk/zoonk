import { createHash } from "node:crypto";
import { type PracticePage, practicePageSchema } from "@zoonk/ai/tasks/practice/practice-page";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange, defineTeamsRead } from "../teams/access/define-teams-capability";
import { notThere, refuse } from "../teams/access/teams-answer";
import { READY_SITUATIONS } from "./ready/ready-situations";
import { practiceTestSchema } from "./self-test";

const channelSchema = z.enum(["phone", "chat"]);

/** Every word of the page in one order, so a test says which page it was made with. */
export function hashPage(page: PracticePage): string {
  return createHash("sha256")
    .update(JSON.stringify(practicePageSchema.parse(page)))
    .digest("hex");
}

export type Tested = { readyId: string | null; test: unknown; testedHash: string | null };

/** The twenty chats this very page was tested with. Null when it was another one. */
export function readTest({ page, test, testedHash }: Tested & { page: PracticePage }) {
  return testedHash === hashPage(page) ? (practiceTestSchema.safeParse(test).data ?? null) : null;
}

/** Whether people may practice this page: it passed its own test, or it's one of ours as we wrote it. */
export function hasPassed({ page, ...tested }: Tested & { page: PracticePage }): boolean {
  const ready = READY_SITUATIONS.find(({ id }) => id === tested.readyId);

  return (
    (ready !== undefined && hashPage(ready.page) === hashPage(page)) ||
    readTest({ ...tested, page })?.problems.length === 0
  );
}

/** What a company wants its people ready for, and what of ours it doesn't use yet. */
export const listSituations = defineTeamsRead({
  input: z.strictObject({}),
  name: "listSituations",
  needs: "writes",
  output: z.object({
    ready: z.array(z.object({ id: z.string(), title: z.string() })),
    yours: z.array(
      z.object({
        done: z.int(),
        given: z.int(),
        id: uuidSchema(),
        isDraft: z.boolean(),
        title: z.string(),
      }),
    ),
  }),
  reach: "company",
  run: async ({ db }) => {
    const situations = await db.teamsSituation.findMany({
      include: { works: { select: { practicedOn: true } } },
      orderBy: { createdAt: "desc" },
    });

    const used = new Set(situations.map(({ readyId }) => readyId));

    return {
      ready: READY_SITUATIONS.filter(({ id }) => !used.has(id)).map(({ id, page }) => ({
        id,
        title: page.title,
      })),
      yours: situations.map(({ id, state, title, works }) => ({
        done: works.filter(({ practicedOn }) => practicedOn !== null).length,
        given: works.length,
        id,
        isDraft: state !== "ready",
        title,
      })),
    };
  },
  tool: true,
});

/** Copies one of ours, which the company can then make its own. */
export const addReadySituation = defineTeamsChange({
  input: z.strictObject({ readyId: z.string() }),
  name: "addReadySituation",
  needs: "writes",
  output: z.object({ situationId: uuidSchema() }),
  reach: "company",
  run: async ({ db }, { readyId }) => {
    const ready = READY_SITUATIONS.find(({ id }) => id === readyId);

    if (!ready) {
      return notThere();
    }

    const { channels, language, page } = ready;

    const added = await db.teamsSituation.create({
      data: { channels: [...channels], language, page, readyId, state: "ready", title: page.title },
    });

    return {
      aboutId: added.id,
      after: { title: page.title },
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
    id: uuidSchema(),
    isOpen: z.boolean(),
    /** Only a tested page can be given: another one has to play itself again. */
    isTested: z.boolean(),
    page: practicePageSchema,
    test: practiceTestSchema.nullable(),
  }),
  reach: "company",
  run: async ({ db }, { situationId }) => {
    const situation = await db.teamsSituation.findFirst({ where: { id: situationId } });

    if (!situation) {
      return notThere();
    }

    const { channels, id, isOpen } = situation;
    const page = practicePageSchema.parse(situation.page);

    return {
      channels: channels.filter((channel) => channel !== "colleague"),
      id,
      isOpen,
      isTested: hasPassed({ ...situation, page }),
      page,
      test: readTest({ ...situation, page }),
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
