import { randomBytes } from "node:crypto";
import { type World, fact, hide, note } from "./base.mts";
import { writeCourse } from "./company.mts";
import { database } from "./sign-in.mts";

/** A company the owner may open: a short course to give, and a way in that works once, which leaves the job locked. */
export async function rowleave(world: World, { company = "" }: Record<string, string> = {}) {
  const { db, make } = await database();
  const { digestToken } = await import("../src/teams/joining/tokens");
  const found = await db.query.teamsCompanies.findFirst({ where: { address: company } });
  if (!found) throw new Error("No such company");
  const { organizationId } = found;
  if (!(await db.query.teamsTrainings.findFirst({ where: { organizationId, title: "Safe lifting" } }))) await writeCourse(organizationId);
  const today = new Date(); today.setUTCHours(0, 0, 0, 0);
  for (const [name, email, role] of [["Will", "will-tries@zoonk.test", "owns"]] as const) {
    const token = randomBytes(32).toString("base64url");
    const there = await db.query.teamsPeople.findFirst({ where: { email, organizationId } });
    if (there) { note("THERE ALREADY", there.id, Boolean(there.userId)); continue; }
    const person = await make("teamsPeople", { approvedAt: today, email, firstDay: today, inviteDigest: digestToken(token), inviteEndsAt: new Date(Date.now() + 30 * 86_400_000), name, organizationId, role });
    note("WAY IN", person.id, `${world.teams.base}/i/${token.slice(0, 20)}`, `REST ${token.slice(20)}`);
    hide(token);
  }
  fact("leave", `WORKS\ta short course is there, and somebody who owns the company waits for the owner`);
}
