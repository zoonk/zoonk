import { tables } from "@zoonk/db";
import "server-only";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { z } from "zod";
import { wordsSchema } from "../../requirements/requirement-schema";
import { defineOwnChange, defineOwnRead } from "../access/define-teams-capability";
import { systemDb } from "../access/system-db";
import { refuse } from "../access/teams-answer";
import { readToday } from "../people/_utils/read-today";
import { nameLawGroups } from "../required/_utils/said-groups";
import { keepText } from "../work/texts";
import { getNoticeVersion } from "./notice-version";

const MAX_WORDS = 10_000;

export const seeNotice = defineOwnRead({
  input: z.strictObject({}),
  name: "seeNotice",
  output: z.object({
    /** What the company said of them that a law asks, in the languages of its card. */
    askedByLaw: z.array(wordsSchema),
    hasRead: z.boolean(),
    line: z.string().nullable(),
    version: z.string(),
  }),
  run: async ({ db }) => {
    const [company, person] = await Promise.all([
      db.query.teamsCompanies.findFirst(),
      db.query.teamsPeople.findFirst(),
    ]);

    const line = company?.noticeLine ?? null;
    const version = getNoticeVersion(line);

    return {
      askedByLaw: nameLawGroups(person?.lawGroups ?? []),
      hasRead: person?.noticeHash === version,
      line,
      version,
    };
  },
});

/** The day somebody read it and the exact words they had in front of them, as our server drew them. */
export const markNoticeRead = defineOwnChange({
  input: z.strictObject({
    language: z.enum(SUPPORTED_LOCALES),
    /** The one on the screen. If the company changed its line meanwhile, they read it again. */
    version: z.string(),
    words: z.string().min(1).max(MAX_WORDS),
  }),
  name: "markNoticeRead",
  output: z.object({ hasRead: z.literal(true) }),
  run: async ({ actor, db, now, tx }, { language, version, words }) => {
    const company = await db.query.teamsCompanies.findFirst();

    if (version !== getNoticeVersion(company?.noticeLine ?? null)) {
      return refuse("changed");
    }

    const theirs = systemDb(tx, actor.organizationId);
    const { today } = await readToday(theirs, now);

    await keepText(theirs, { kind: "notice", language, title: version, words });

    await db.update(tables.teamsPeople).set({ noticeHash: version, noticeReadOn: today });

    return { hasRead: true as const };
  },
});
