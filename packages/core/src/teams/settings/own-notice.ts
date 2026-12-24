import "server-only";
import { toUTCMidnight } from "@zoonk/utils/date";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { z } from "zod";
import { defineOwnChange, defineOwnRead } from "../access/define-teams-capability";
import { systemDb } from "../access/system-db";
import { keepText } from "../work/texts";
import { getNoticeVersion } from "./notice-version";

const MAX_WORDS = 10_000;

/** What somebody reads of it themselves, and whether they read these words already. */
export const seeNotice = defineOwnRead({
  input: z.strictObject({}),
  name: "seeNotice",
  output: z.object({ hasRead: z.boolean(), line: z.string().nullable() }),
  run: async ({ db }) => {
    const [company, person] = await Promise.all([
      db.teamsCompany.findFirst(),
      db.teamsPerson.findFirst(),
    ]);

    const line = company?.noticeLine ?? null;
    return { hasRead: person?.noticeHash === getNoticeVersion(line), line };
  },
});

/** Keeps the day somebody read it and the exact words they had in front of them, as our server drew them. */
export const markNoticeRead = defineOwnChange({
  input: z.strictObject({
    language: z.enum(SUPPORTED_LOCALES),
    words: z.string().min(1).max(MAX_WORDS),
  }),
  name: "markNoticeRead",
  output: z.object({ hasRead: z.literal(true) }),
  run: async ({ actor, db, now, tx }, { language, words }) => {
    const company = await db.teamsCompany.findFirst();
    const version = getNoticeVersion(company?.noticeLine ?? null);

    await keepText(systemDb(tx, actor.organizationId), {
      kind: "notice",
      language,
      title: version,
      words,
    });

    await db.teamsPerson.updateMany({
      data: { noticeHash: version, noticeReadOn: toUTCMidnight(now) },
    });

    return { hasRead: true as const };
  },
});
