import { z } from "zod";
import { defineTeamsChange, defineTeamsRead } from "../access/define-teams-capability";
import { refuse } from "../access/teams-answer";
import { oweMessages } from "../messages/owe-message";
import { getNoticeVersion } from "./notice-version";

const MAX_LINE = 280;

const HERE = { approvedAt: { not: null }, leftOn: null, stays: { some: { toDay: null } } };

/** Whoever came in and hasn't read this version, besides whoever sends it, who has it open. */
function toSend({ personId, version }: { personId: string; version: string }) {
  return {
    ...HERE,
    OR: [{ noticeHash: null }, { noticeHash: { not: version } }],
    id: { not: personId },
    userId: { not: null },
  };
}

/** What everybody reads before their first course, and how many did. */
export const readNotice = defineTeamsRead({
  input: z.strictObject({}),
  name: "readNotice",
  needs: "runs",
  output: z.object({
    line: z.string().nullable(),
    /** Whoever came in. Somebody invited reads it when they do. */
    people: z.int().nonnegative(),
    /** Whoever asks has it open, so they're one of them: the rest is who gets an email. */
    read: z.int().nonnegative(),
    /** How many get an email when it's sent. */
    unread: z.int().nonnegative(),
  }),
  reach: "people",
  run: async ({ actor: { personId }, db }) => {
    const { noticeLine } = await db.teamsCompany.findFirstOrThrow();
    const version = getNoticeVersion(noticeLine);

    const [people, unread] = await Promise.all([
      db.teamsPerson.count({ where: { ...HERE, userId: { not: null } } }),
      db.teamsPerson.count({ where: toSend({ personId, version }) }),
    ]);

    return { line: noticeLine, people, read: people - unread, unread };
  },
  tool: false,
});

/** The one line a company adds. What we say of what it sees isn't its to change. */
export const changeNoticeLine = defineTeamsChange({
  input: z.strictObject({ line: z.string().trim().max(MAX_LINE) }),
  name: "changeNoticeLine",
  needs: "runs",
  output: z.object({ line: z.string().nullable() }),
  reach: "company",
  run: async ({ db }, { line }) => {
    const { noticeLine } = await db.teamsCompany.findFirstOrThrow();
    const saved = line || null;
    await db.teamsCompany.updateMany({ data: { noticeLine: saved }, where: {} });
    return { after: { line: saved }, before: { line: noticeLine }, output: { line: saved } };
  },
  tool: false,
});

/** Writes to whoever came in and hasn't read it, once a day at most. */
export const sendNotice = defineTeamsChange({
  input: z.strictObject({}),
  name: "sendNotice",
  needs: "runs",
  output: z.object({ people: z.int().nonnegative() }),
  reach: "people",
  run: async ({ actor: { personId }, db, tx }) => {
    const { noticeLine } = await db.teamsCompany.findFirstOrThrow();
    const version = getNoticeVersion(noticeLine);

    const unread = await db.teamsPerson.findMany({
      select: { id: true },
      where: toSend({ personId, version }),
    });

    if (unread.length === 0) {
      return refuse("everybodyRead");
    }

    const people = unread.length;

    await oweMessages(tx, {
      about: version,
      kind: "notice",
      personIds: unread.map(({ id }) => id),
    });

    return { after: { people }, before: null, output: { people } };
  },
  tool: false,
});
