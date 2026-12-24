import "server-only";
import { prisma } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { getInstrumentWaitlistCacheTag } from "../cache/tags";
import { getSession } from "../users/get-session";
import { toInstrumentWaitlistEntryView } from "./_utils/instrument-waitlist-entry-view";
import { type InstrumentWaitlistEntryView } from "./instrument-waitlist-contract";

export async function listInstrumentWaitlist(): Promise<InstrumentWaitlistEntryView[] | null> {
  "use cache: private";

  const session = await getSession();

  if (!session) {
    return null;
  }

  cacheTag(getInstrumentWaitlistCacheTag(session.user.id));

  const entries = await prisma.orm.public.InstrumentWaitlistEntry.where({ userId: session.user.id })
    .orderBy([(row) => row.createdAt.asc(), (row) => row.id.asc()])
    .all();

  return entries.map((entry) => toInstrumentWaitlistEntryView(entry));
}
