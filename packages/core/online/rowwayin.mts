import { randomBytes } from "node:crypto";
import { LAPTOP, type World, hide, look, openPerson, step } from "./base.mts";
import { makeCompany } from "./company.mts";
import { database } from "./sign-in.mts";

/** The way in left for the owner, tried with somebody else in a company of its own. */
export async function rowwayin(world: World) {
  const { db, make } = await database();
  const { digestToken } = await import("../src/teams/joining/tokens");
  const { address, organizationId } = await makeCompany();
  const token = randomBytes(32).toString("base64url"), today = new Date(); today.setUTCHours(0, 0, 0, 0); hide(token);
  await make("teamsPeople", { approvedAt: today, email: `${address}@zoonk.test`, firstDay: today, inviteDigest: digestToken(token), inviteEndsAt: new Date(Date.now() + 86_400_000), name: "Will", organizationId, role: "owns" });
  const { page } = await openPerson(world, "owner", LAPTOP);
  await step("wayin", "A link that works once opens the company as its owner", async () => {
    await page.goto(`/i/${token}`); await page.waitForTimeout(2500); await look(page, "wayin-link", { full: false });
    await page.getByRole("main").getByRole("button").or(page.locator("form button")).first().click().catch(async () => page.getByRole("button").last().click());
    await page.waitForTimeout(5000); await look(page, "wayin-in", { full: false });
    const words = (await page.locator("body").innerText()).replaceAll(/\s+/gu, " ").slice(0, 260);
    const people = await db.query.teamsPeople.findMany({ columns: { name: true, userId: true }, where: { organizationId } });
    if (!people.find(({ name }) => name === "Will")?.userId) throw new Error(`Not in: ${words}`);
    return `${new URL(page.url()).pathname.replace(address, "…")}: ${words}`;
  }, page);
}
