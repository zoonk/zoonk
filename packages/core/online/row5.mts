import { LAPTOP, type World, fact, look, note, openBrowser, step } from "./base.mts";
import { makeCompany, openMember, readLedger } from "./company.mts";
import { payOnStripe } from "./stripe.mts";
import { database } from "./sign-in.mts";

/** The whole of paying, on Stripe's sandbox: card, one more person, the month, another card, stopping. */
export async function row5(world: World, { country = "US" }: Record<string, string> = {}) {
  const { db, matching, tables } = await database();
  await openBrowser();
  const company = await makeCompany({ country, pays: false, people: { owner: ["Paula Nunes", "owns"], worker: ["Noah Reyes", "learns"] }, ...(country === "BR" ? { region: "SP", timeZone: "America/Sao_Paulo" } : {}) });
  const { address, organizationId } = company;
  const { page } = await openMember(world, company, "owner", LAPTOP);
  const bill = `/c/${address}/settings/billing`;
  const plan = () => db.query.subscriptions.findFirst({ orderBy: { id: "desc" }, where: { referenceId: organizationId } });
  if (!(await step("5", `Paying with Stripe's test card (${country})`, async () => {
    await page.goto(bill);
    await look(page, "5-offer");
    await payOnStripe(page, "5");
    const now = await plan();
    if (now?.status !== "active") throw new Error(`Back from Stripe, the plan is ${now?.status ?? "not there"}`);
    return `the plan is ${now.status}`;
  }, page))) return;

  const readMonth = async () => {
    await page.goto(bill);
    await page.waitForTimeout(1500);
    const words = (await page.locator("main").innerText()).replaceAll(/\s+/gu, " ");
    const { period } = await readLedger(organizationId);
    return { settled: Number(period?.settledMicros ?? 0) / 1e6, words: words.slice(0, 500) };
  };
  await step("5", "The month as the page says it, then with one more person", async () => {
    const before = await readMonth();
    await look(page, "5-month");
    const joined = new Date(); joined.setUTCHours(0, 0, 0, 0);
    await page.goto(`/c/${address}/people/add`);
    await page.getByRole("textbox", { name: "Or paste their names" }).fill("Lia Torres, lia@finch.example");
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByRole("button", { name: /^Add (?!people)/u }).last().click();
    await page.waitForTimeout(3000);
    const after = await readMonth();
    await look(page, "5-month-one-more");
    note("BILL", before, after);
    return `before: ${before.words.slice(0, 160)} | after: ${after.words.slice(0, 160)}`;
  }, page);
  await step("5", "Changing the card opens Stripe's page and comes back", async () => {
    await page.goto(bill);
    await page.getByRole("button", { name: "Card and billing details" }).click();
    await page.waitForURL(/billing\.stripe\.com/u, { timeout: 40_000 });
    await page.waitForTimeout(3500);
    await look(page, "5-portal");
  }, page);
  await step("5", "Canceling, then keeping it, then canceling again", async () => {
    const press = async (name: string) => { await page.goto(bill); await page.getByRole("button", { name }).click(); };
    await press("Cancel the plan");
    await look(page, "5-cancel-asks", { full: false });
    await page.getByRole("alertdialog").getByRole("button", { name: "Cancel the plan" }).click();
    await page.waitForTimeout(4000);
    if (!(await plan())?.cancelAtPeriodEnd) throw new Error("It doesn’t end at the month’s end");
    await look(page, "5-canceled");
    await press("Keep the plan");
    await page.waitForTimeout(4000);
    if ((await plan())?.cancelAtPeriodEnd) throw new Error("Keeping it didn’t take");
    await press("Cancel the plan");
    await page.getByRole("alertdialog").getByRole("button", { name: "Cancel the plan" }).click();
    await page.waitForTimeout(4000);
    return `ends ${(await plan())?.periodEnd?.toISOString().slice(0, 10)}`;
  }, page);
  await step("5", "A card that's refused", async () => {
    const poor = await makeCompany({ pays: false });
    const other = await openMember(world, poor, "owner", LAPTOP);
    await other.page.goto(`/c/${poor.address}/settings/billing`);
    await payOnStripe(other.page, "5-refused", "4000000000000002").catch((error: unknown) => note("as it should", String(error).split("\n")[0]));
    const said = (await Promise.all(other.page.frames().map((frame) => frame.getByText(/declined/iu).first().innerText({ timeout: 1500 }).catch(() => "")))).find(Boolean);
    await look(other.page, "5-refused", { full: false });
    if (await db.$count(tables.subscriptions, matching.subscriptions({ referenceId: poor.organizationId, status: "active" }))) throw new Error("It has a plan without paying");
    if (!said) throw new Error("Nobody got a plan, and the page never said the card was refused");
    return `“${said}”, and no plan`;
  });
  fact("5", "UNTRIED\tStripe's own events don't reach a test version: a renewal, a card that fails later, a refund");
}
