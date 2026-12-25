import { sql, tables } from "@zoonk/db";

/** What a source holds once somebody dealt with its last change. */
export const SETTLED_NOTICE = {
  noticeFailures: 0,
  unnoticedChangedAt: null,
  unnoticedChanges: null,
  unnoticedFromHash: null,
  unnoticedRevision: sql`${tables.sources.unnoticedRevision} + ${1}`,
};
