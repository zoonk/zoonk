import "server-only";
import { type TransactionClient } from "@zoonk/db";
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

/** The practice a colleague opened with this code, in this company and in the last hour. */
async function findInvite(
  tx: TransactionClient,
  { actor, code, now }: { actor: TeamsActor; code: string; now: Date },
): Promise<Invite | null> {
  const db = systemDb(tx, actor.organizationId);

  const waiting = await db.practiceRun.findMany({
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    where: {
      channel: "colleague",
      createdAt: { gt: new Date(now.getTime() - CODE_MS) },
      endedAt: null,
      userId: { not: actor.userId },
    },
  });

  const run = waiting.find(({ id }) => toColleagueCode(id) === code);
  const page = runPageSchema.safeParse(run?.page).data;

  const by = run
    ? await db.teamsPerson.findFirst({ where: { leftOn: null, userId: run.userId } })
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

/** The same, for whoever has only typed a few wrong ones lately. A wrong one counts, so its caller never throws. */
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
  /** Who the one who plays is. */
  person: z.string(),
  side: z.enum(["answer", "play"]),
  title: z.string(),
});

export type ColleagueInvite = z.output<typeof inviteSchema>;

/** What a code opens, before anything starts: who asked, about what, and who this person would be. */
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
    const { hides, limit, person, title, wants } = page.scene;
    const part = side === "play" ? { hides, limit, wants } : null;
    return { invite: { by, part, person: person.name, side, title }, isPaused };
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

/**
 * Opens the other side of a colleague's practice, on their own phone: the same person with the same secret. Each
 * keeps a run of their own with no words in it, and both count.
 */
export const joinColleague = defineOwnChange({
  input: codeInput,
  name: "joinColleague",
  /** Null for a wrong code, or after too many. */
  output: z.object({ runId: uuidSchema().nullable() }),
  run: async ({ actor, db, now, tx }, { code }) => {
    const { invite: found } = await tryCode(tx, { actor, code, now });

    if (!found) {
      return { runId: null };
    }

    const system = systemDb(tx, actor.organizationId);

    // One phone at a time: whoever comes second reads what the first one wrote.
    await system.practiceRun.updateMany({ data: { updatedAt: now }, where: { id: found.runId } });
    const invite = await findInvite(tx, { actor, code, now });

    if (!invite) {
      return { runId: null };
    }

    const { by, page, result, runId: theirs, side, situationId } = invite;

    if (result.partner) {
      const mine = await db.practiceRun.findFirst({
        where: { endedAt: null, id: result.partner.runId },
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
      page: { ...page, side },
      tx,
    });

    await db.practiceRun.updateMany({
      data: { result: runResultSchema.parse({ partner: { name: by, runId: theirs } }) },
      where: { id: runId },
    });

    await system.practiceRun.updateMany({
      data: { result: { ...result, partner: { name: actor.name, runId } } },
      where: { id: theirs },
    });

    return { runId };
  },
});
