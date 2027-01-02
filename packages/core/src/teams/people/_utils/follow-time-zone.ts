import "server-only";
import { db, tables } from "@zoonk/db";
import { TIME_ZONE_COOKIE, isValidTimeZone } from "@zoonk/utils/time-zone";
import { cookies } from "next/headers";
import { after } from "next/server";
import { ownDb } from "../../access/own-db";
import { type FoundActor } from "../../access/teams-actor";

/** What a browser that hides where it is says. Nobody lives there. */
const HIDDEN = "UTC";

/**
 * What we write arrives in somebody's own hours, wherever they last saved something from. It's kept once the
 * answer is out: inside that save, it and a lead's change to the same person would each wait for the other.
 */
export async function followTimeZone(actor: FoundActor): Promise<void> {
  const jar = await cookies();
  const sent = jar.get(TIME_ZONE_COOKIE)?.value;

  if (!sent || sent === HIDDEN || !isValidTimeZone(sent)) {
    return;
  }

  const { company, theirs } = actor.timeZones;
  const timeZone = sent === company ? null : sent;

  if (timeZone !== theirs) {
    after(async () => {
      await ownDb(db, actor).update(tables.teamsPeople).set({ timeZone });
    });
  }
}
