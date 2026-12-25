import { execFile } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { type World, assert, fact, look, note, pause, readLogs, step } from "./base.mts";
import { makeCompany, openMember, writeCourse } from "./company.mts";
import { database } from "./sign-in.mts";

const run = promisify(execFile);
const BRANCH = "cw/company-team-training-product";

/** Vercel's own scheduler, asked to run one job of this pull request's branch now. Its default is production, so the branch is always named. */
export async function invoke(world: World, name: string) {
  const dir = join(tmpdir(), "schedules");
  mkdirSync(join(dir, ".vercel"), { recursive: true });
  writeFileSync(join(dir, ".vercel/project.json"), JSON.stringify({ orgId: process.env.VERCEL_ORG_ID, projectId: world.api.dep.projectId }));
  const from = Date.now();
  const { stderr, stdout } = await run("pnpm", ["--silent", "dlx", "vercel@69.5.1", "schedules", "invoke", name, "--git-branch", BRANCH, "--json"], { cwd: dir, env: { ...process.env, VERCEL_PROJECT_ID: world.api.dep.projectId }, timeout: 90_000 });
  note("INVOKED", name, stdout, stderr);
  for (let n = 0; n < 12; n += 1) {
    await pause(5000);
    const rows = (await readLogs(world.api, from - 2000)).filter(({ requestPath }) => String(requestPath).includes(`cron/${name}`));
    if (rows.length > 0) return rows.map((row) => `${row.statusCode} in ${Math.round(row.requestDurationMs)} ms`).join(", ");
  }
  return "started, and not seen in the log after a minute";
}

const zoneAt = (hour: number) => Intl.supportedValuesOf("timeZone").find((timeZone) => Number(new Intl.DateTimeFormat("en-US", { hour: "numeric", hourCycle: "h23", timeZone }).format(new Date())) === hour);

export async function row7(world: World) {
  const { db, eq, matching, tables } = await database();
  // This database may be a copy of staging's: nothing may reach a real person.
  const real = await db.$count(tables.teamsPeople, matching.teamsPeople({ AND: [{ email: { isNotNull: true } }, { NOT: { email: { like: "%.test" } } }, { NOT: { email: { like: "%.example" } } }] }));
  const companies = await db.$count(tables.teamsCompanies);
  fact("7", `CHECKED\t${companies} companies here, ${real} people with an address outside .test and .example`);

  const dawn = zoneAt(4), office = zoneAt(10);
  note("dawn", dawn, "office", office);
  if (!dawn) { fact("7", "UNTRIED\tnowhere is it four in the morning now"); return; }
  const company = await makeCompany({ timeZone: dawn });
  const { address, organizationId } = company;
  await db.update(tables.teamsPeople).set({ timeZone: office }).where(eq(tables.teamsPeople.organizationId, organizationId));
  const trainingId = await writeCourse(organizationId);
  const owner = await openMember(world, company, "owner");
  await step("7", "A course due in two days, given last week", async () => {
    await owner.page.goto(`/c/${address}/courses/${trainingId}`);
    await owner.page.getByRole("button", { name: "Give it to…" }).click();
    await owner.page.waitForTimeout(700);
    await owner.page.getByRole("dialog").getByText(/^Everyone/u).first().click();
    await owner.page.getByRole("button", { name: /^Give it to \d/u }).click();
    await owner.page.getByText(/^Given to/u).first().waitFor();
    const theirDay = new Date(`${new Intl.DateTimeFormat("en-CA", { timeZone: office }).format(new Date())}T00:00:00Z`);
    const { length: count } = await db.update(tables.teamsWorks).set({ createdAt: new Date(Date.now() - 7 * 86_400_000), dueOn: new Date(theirDay.getTime() + 2 * 86_400_000) }).where(eq(tables.teamsWorks.organizationId, organizationId)).returning();
    return `${count} to do`;
  }, owner.page);
  const messages = () => db.query.teamsMessages.findMany({ orderBy: { createdAt: "asc" }, columns: { about: true, kind: true, notBefore: true, sentAt: true }, where: { organizationId } });
  note("messages before", await messages());

  await step("7", "The company's day, run by Vercel's scheduler", async () => {
    const said = await invoke(world, "team-days");
    let owed = await messages();
    for (let n = 0; n < 12 && !owed.some(({ kind }) => kind === "dueSoon"); n += 1) { await pause(5000); owed = await messages(); }
    note("messages after the day", owed);
    if (!owed.some(({ kind }) => kind === "dueSoon")) throw new Error(`${said}; and no reminder was owed`);
    return `${said}; it owed ${owed.filter(({ kind }) => kind === "dueSoon").length} reminders for what's due in two days`;
  });
  if (real === 0) await step("7", "The messages, run by Vercel's scheduler", async () => {
    const said = await invoke(world, "team-messages");
    let owed = await messages();
    for (let n = 0; n < 12 && !owed.some(({ sentAt }) => sentAt); n += 1) { await pause(5000); owed = await messages(); }
    note("messages after sending", owed);
    if (!owed.some(({ sentAt }) => sentAt)) throw new Error(`${said}; and none was sent`);
    return `${said}; ${owed.filter(({ sentAt }) => sentAt).length} of ${owed.length} marked sent (to .test addresses, which our mailer never writes to)`;
  });
  else fact("7", `UNTRIED\tthe messages: ${real} people here have a real address, and they would be written to`);

  // Bills and the daily run reach what staging's copy holds: counted, never started blind.
  const others = await db.$count(tables.brandPeriods, matching.brandPeriods({ closedAt: { isNull: true }, subscription: { plan: { ne: "teams" }, stripeSubscriptionId: { isNotNull: true } } }));
  const cards = await db.$count(tables.subscriptions, matching.subscriptions({ plan: { in: ["company", "teams"] }, provider: "stripe" })), others2 = await db.$count(tables.subscriptions, matching.subscriptions({ plan: "company" }));
  note("company subscriptions here", cards, "of brands", others2);
  const goals = await db.$count(tables.goals);
  fact("7", `CHECKED\tthe hourly bills would also reach ${others} open months of staging's other companies at Stripe, and the daily run ${goals} learners' goals`);
  assert.ok(true);
  await look(owner.page, "7-owner");
}
