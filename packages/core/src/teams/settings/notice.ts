import { z } from "zod";
import { defineTeamsChange, defineTeamsRead } from "../access/define-teams-capability";
import { refuse } from "../access/teams-answer";
import { oweMessages } from "../messages/owe-message";
import { getNoticeVersion } from "./notice-version";

const MAX_LINE = 280;
const MOST_NAMED = 2;

const HERE = { approvedAt: { not: null }, leftOn: null, stays: { some: { toDay: null } } };

/** What everybody reads before their first course, how many did, and who they're told to ask. */
export const readNotice = defineTeamsRead({
  input: z.strictObject({}),
  name: "readNotice",
  needs: "runs",
  output: z.object({
    askNames: z.array(z.string()),
    line: z.string().nullable(),
    people: z.int().nonnegative(),
    read: z.int().nonnegative(),
  }),
  reach: "people",
  run: async ({ db }) => {
    const { noticeLine } = await db.teamsCompany.findFirstOrThrow();

    const [people, read, answers] = await Promise.all([
      db.teamsPerson.count({ where: HERE }),
      db.teamsPerson.count({ where: { ...HERE, noticeHash: getNoticeVersion(noticeLine) } }),
      db.teamsPerson.findMany({
        orderBy: [{ role: "asc" }, { createdAt: "asc" }],
        take: MOST_NAMED,
        where: { ...HERE, role: { in: ["runs", "owns"] } },
      }),
    ]);

    return { askNames: answers.map(({ name }) => name), line: noticeLine, people, read };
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
  run: async ({ db, tx }) => {
    const { noticeLine } = await db.teamsCompany.findFirstOrThrow();
    const version = getNoticeVersion(noticeLine);

    const unread = await db.teamsPerson.findMany({
      select: { id: true },
      where: {
        ...HERE,
        OR: [{ noticeHash: null }, { noticeHash: { not: version } }],
        userId: { not: null },
      },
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
