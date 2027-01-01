import { practicePersonSchema } from "@zoonk/ai/tasks/practice/practice-page";
import "server-only";
import { type TransactionClient, desc, eq, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineOwnChange } from "../teams/access/define-teams-capability";
import { systemDb } from "../teams/access/system-db";
import { type TeamsActor } from "../teams/access/teams-actor";
import { type TeamsAnswer, refuse } from "../teams/access/teams-answer";
import { countWrongCode, isPausedFromCodes } from "./_utils/code-tries";
import { findWaitingWork } from "./_utils/find-waiting-work";
import { runOwn } from "./_utils/run-own";
import { CODE_MS, toColleagueCode } from "./colleague-code";
import {
  type PracticeSide,
  type RunPage,
  type RunResult,
  runPageSchema,
  runResultSchema,
} from "./practice-run";
import { openRun } from "./start-practice";

const codeInput = z.strictObject({ code: z.string().regex(/^\d{6}$/u) });

const OTHER: Record<PracticeSide, PracticeSide> = { answer: "play", play: "answer" };

type Invite = {
  by: string;
  page: RunPage;
  result: RunResult;
  runId: string;
  side: PracticeSide;
  situationId: string | null;
};

async function findInvite(
  tx: TransactionClient,
  { actor, code, now }: { actor: TeamsActor; code: string; now: Date },
): Promise<Invite | null> {
  const db = systemDb(tx, actor.organizationId);

  const waiting = await db.query.practiceRuns.findMany({
    orderBy: (row) => [desc(row.createdAt), desc(row.id)],
    where: {
      channel: "colleague",
      createdAt: { gt: new Date(now.getTime() - CODE_MS) },
      endedAt: { isNull: true },
      userId: { ne: actor.userId },
    },
  });

  const run = waiting.find(({ id }) => toColleagueCode(id) === code);
  const page = runPageSchema.safeParse(run?.page).data;

  const by = run
    ? await db.query.teamsPeople.findFirst({
        where: { leftOn: { isNull: true }, userId: run.userId },
      })
    : null;

  return run && page?.side && by
    ? {
        by: by.name,
        page,
        result: runResultSchema.parse(run.result ?? {}),
        runId: run.id,
        side: OTHER[page.side],
        situationId: run.situationId,
      }
    : null;
}

/** A wrong code counts, so its caller never throws. */
async function tryCode(
  tx: TransactionClient,
  asked: { actor: TeamsActor; code: string; now: Date },
): Promise<{ invite: Invite | null; isPaused: boolean }> {
  const tried = { code: asked.code, now: asked.now, userId: asked.actor.userId };

  if (await isPausedFromCodes(tx, tried)) {
    return { invite: null, isPaused: true };
  }

  const invite = await findInvite(tx, asked);

  if (!invite) {
    await countWrongCode(tx, tried);
  }

  return { invite, isPaused: false };
}

const inviteSchema = z.object({
  by: z.string(),
  /** What the other person wants and hides, for whoever is about to play them. Never for whoever answers. */
  part: z.object({ hides: z.string(), limit: z.string(), wants: z.string() }).nullable(),
  person: practicePersonSchema,
  side: z.enum(["answer", "play"]),
});

export type ColleagueInvite = z.output<typeof inviteSchema>;

const openColleagueCode = defineOwnChange({
  input: codeInput,
  name: "openColleagueCode",
  output: z.object({ invite: inviteSchema.nullable(), isPaused: z.boolean() }),
  run: async ({ actor, now, tx }, { code }) => {
    const { invite, isPaused } = await tryCode(tx, { actor, code, now });

    if (!invite) {
      return { invite: null, isPaused };
    }

    const { by, page, side } = invite;
    const { hides, limit, person, wants } = page.scene;
    const part = side === "play" ? { hides, limit, wants } : null;
    return { invite: { by, part, person, side }, isPaused };
  },
});

/** For the page a code opens, which has a write in it: never call it inside a cache. */
export function openCode(sent: {
  code: string;
  company: string;
}): Promise<TeamsAnswer<z.output<typeof openColleagueCode.output>>> {
  const { code, company } = sent;
  return runOwn({ capability: openColleagueCode, company, sent: { code } });
}

/** Each keeps a run of their own with no words in it, and both count. */
export const joinColleague = defineOwnChange({
  input: codeInput,
  name: "joinColleague",
  output: z.object({ runId: uuidSchema().nullable() }),
  run: async ({ actor, db, now, tx }, { code }) => {
    const { invite: found } = await tryCode(tx, { actor, code, now });

    if (!found) {
      return { runId: null };
    }

    const system = systemDb(tx, actor.organizationId);

    // One phone at a time: whoever comes second reads what the first one wrote.
    await system
      .update(tables.practiceRuns)
      .set({ updatedAt: now })
      .where(eq(tables.practiceRuns.id, found.runId));

    const invite = await findInvite(tx, { actor, code, now });

    if (!invite) {
      return { runId: null };
    }

    const { by, page, result, runId: theirs, side, situationId } = invite;

    if (result.partner) {
      const mine = await db.query.practiceRuns.findFirst({
        where: { endedAt: { isNull: true }, id: result.partner.runId },
      });

      return mine ? { runId: mine.id } : refuse("taken");
    }

    const { runId } = await openRun({
      actor,
      data: {
        channel: "colleague",
        situationId,
        workId: situationId && (await findWaitingWork(db, situationId)),
      },
      db,
      now,
      toPage: () => ({ ...page, side }),
      tx,
    });

    await db
      .update(tables.practiceRuns)
      .set({ result: runResultSchema.parse({ partner: { name: by, runId: theirs } }) })
      .where(eq(tables.practiceRuns.id, runId));

    await system
      .update(tables.practiceRuns)
      .set({ result: { ...result, partner: { name: actor.name, runId } } })
      .where(eq(tables.practiceRuns.id, theirs));

    return { runId };
  },
});
