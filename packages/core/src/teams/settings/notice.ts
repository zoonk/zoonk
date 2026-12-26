import { type Filter, foundRow, tables } from "@zoonk/db";
import { z } from "zod";
import { defineTeamsChange, defineTeamsRead } from "../access/define-teams-capability";
import { matching } from "../access/matching";
import { refuse } from "../access/teams-answer";
import { oweMessages } from "../messages/owe-message";
import { findWhoHears, hearsSchema } from "../messages/who-hears";
import { getNoticeVersion } from "./notice-version";

const MAX_LINE = 280;

const HERE = {
  approvedAt: { isNotNull: true },
  leftOn: { isNull: true },
  stays: { toDay: { isNull: true } },
} satisfies Filter<"teamsPeople">;

function toSend({ personId, version }: { personId: string; version: string }) {
  return {
    ...HERE,
    OR: [{ noticeHash: { isNull: true } }, { noticeHash: { ne: version } }],
    id: { ne: personId },
    userId: { isNotNull: true },
  } satisfies Filter<"teamsPeople">;
}

export const readNotice = defineTeamsRead({
  input: z.strictObject({}),
  name: "readNotice",
  needs: "runs",
  output: z.object({
    line: z.string().nullable(),
    people: z.int().nonnegative(),
    /** Whoever asks has it open, so they're one of them: the rest is who gets an email. */
    read: z.int().nonnegative(),
    unread: z.int().nonnegative(),
  }),
  reach: "people",
  run: async ({ actor: { personId }, db }) => {
    const { noticeLine } = foundRow(await db.query.teamsCompanies.findFirst());
    const version = getNoticeVersion(noticeLine);

    const [people, unread] = await Promise.all([
      db.$count(tables.teamsPeople, matching.teamsPeople({ ...HERE, userId: { isNotNull: true } })),
      db.$count(tables.teamsPeople, matching.teamsPeople(toSend({ personId, version }))),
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
    const { noticeLine } = foundRow(await db.query.teamsCompanies.findFirst());
    const saved = line || null;
    await db.update(tables.teamsCompanies).set({ noticeLine: saved });
    return { after: { line: saved }, before: { line: noticeLine }, output: { line: saved } };
  },
  tool: false,
});

export const sendNotice = defineTeamsChange({
  input: z.strictObject({}),
  name: "sendNotice",
  needs: "runs",
  output: hearsSchema,
  reach: "people",
  run: async ({ actor: { personId }, db, now, tx }) => {
    const { noticeLine } = foundRow(await db.query.teamsCompanies.findFirst());
    const version = getNoticeVersion(noticeLine);

    const unread = await db.query.teamsPeople.findMany({
      columns: { id: true },
      where: toSend({ personId, version }),
    });

    if (unread.length === 0) {
      return refuse("everybodyRead");
    }

    const personIds = unread.map(({ id }) => id);
    await oweMessages(tx, { about: version, kind: "notice", personIds });
    const hears = await findWhoHears(db, { kind: "notice", now, personIds });
    return { after: { people: unread.length }, before: null, output: hears };
  },
  tool: false,
});
