import { type World, fact, note, pause, step } from "./base.mts";
import { invoke } from "./row7.mts";
import { database } from "./sign-in.mts";

/** The hourly bills. It reaches Stripe for every company that pays here, so it runs only while all of them are ours. */
export async function row7bills(world: World) {
  const { db } = await database();
  const paying = await db.query.subscriptions.findMany({ columns: { plan: true, referenceId: true }, where: { plan: { in: ["company", "teams"] }, provider: "stripe" } });
  const ours = await db.query.teamsPeople.findMany({ columns: { organizationId: true }, where: { email: { like: "%.test" } } });
  const others = paying.filter(({ referenceId }) => !ours.some(({ organizationId }) => organizationId === referenceId));
  if (others.length > 0) { fact("7", `UNTRIED\tthe hourly bills: ${others.length} paying companies here aren't made up`); return; }
  const rates = () => db.query.exchangeRates.findMany({ limit: 8, orderBy: { day: "desc" } });
  note("rates before", await rates());
  await step("7", "The hourly bills, run by Vercel's scheduler", async () => {
    const had = (await rates()).length, said = await invoke(world, "company-bills");
    for (let n = 0; n < 12 && (await rates()).length <= had; n += 1) await pause(5000);
    const now = await rates();
    note("rates after", now);
    if (now.length === 0) throw new Error(`${said}; and no exchange rate was saved`);
    return `${said}; rates saved for ${[...new Set(now.map(({ currency }) => currency))].join(", ")} of ${now[0]!.day.toISOString().slice(0, 10)}, with ${paying.length} made-up paying companies`;
  });
}
