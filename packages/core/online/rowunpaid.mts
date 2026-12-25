import { LAPTOP, type World, look, note, openPage, openPerson, pause, step } from "./base.mts";
import { invoke } from "./row7.mts";
import { database, signInOnScreen } from "./sign-in.mts";
import { fillOnStripe } from "./stripe.mts";

/** The last bill of a company that closed with a card Stripe refuses, an hour later: Stripe only tries the card then. */
export async function rowunpaid(world: World, { company = "" }: Record<string, string> = {}) {
  const { db } = await database();
  const found = await db.query.teamsCompanies.findFirst({ where: { address: company }, with: { people: true } });
  if (!found) throw new Error("No such company");
  const { organizationId } = found, owner = found.people.find(({ role }) => role === "owns")!;
  const user = await db.query.users.findFirst({ where: { id: owner.userId! } });
  const { page } = await openPerson(world, "owner", LAPTOP);
  await page.goto("/"); await page.getByRole("link", { name: "Log in" }).first().click();
  await signInOnScreen(world, page, { email: user!.email, name: owner.name });
  const read = async () => { await page.goto(`/c/${company}/settings/billing`); await page.waitForTimeout(3000); return (await page.locator("main").innerText()).replaceAll(/\s+/gu, " ").replace("Settings Plan and bills ", "").slice(0, 330); };
  const periods = () => db.query.brandPeriods.findMany({ where: { organizationId } });
  await step("unpaid", "A last bill the card refused says so", async () => {
    note("INVOKED", await invoke(world, "company-bills"));
    let said = "";
    for (let n = 0; n < 5; n += 1) { await pause(12_000); said = await read(); if (said.includes("Not paid")) break; }
    await look(page, "unpaid"); note("PERIODS", await periods());
    if (!said.includes("Not paid")) throw new Error(`It never says so: ${said}`);
    return said;
  }, page);
  await step("unpaid", "“Pay” opens Stripe's page, a good card pays it, and it's gone from the page", async () => {
    const link = page.getByRole("link", { name: /^Pay/u }).first();
    const paying = await openPage(world, page.context(), "paying");
    await paying.goto((await link.getAttribute("href", { timeout: 8000 }))!); await paying.waitForTimeout(6000); await look(paying, "unpaid-stripe", { full: false });
    if (!/stripe\.com$/u.test(new URL(paying.url()).hostname) || !/test|sandbox/iu.test(await paying.locator("body").innerText())) throw new Error("This isn't Stripe's test page, so nothing was typed");
    await fillOnStripe(paying, "unpaid", "4242424242424242"); await paying.waitForTimeout(7000);
    for (let n = 0; n < 2 && (await paying.getByText("Pay with card").count()); n += 1) { const at = await paying.getByRole("button", { name: /^Pay/u }).last().boundingBox(); note("PRESSED AGAIN", at); if (at) await paying.mouse.click(at.x + at.width / 2, at.y + at.height / 2); await paying.waitForTimeout(12_000); }
    note("STRIPE AFTER", (await paying.locator("body").innerText()).replaceAll(/\s+/gu, " ").slice(0, 300)); await look(paying, "unpaid-paid", { full: false });
    let said = await read();
    if (said.includes("Not paid")) { note("INVOKED", await invoke(world, "company-bills")); for (let n = 0; n < 5; n += 1) { await pause(12_000); said = await read(); if (!said.includes("Not paid")) break; } }
    await look(page, "unpaid-after"); note("PERIODS", await periods());
    if (said.includes("Not paid")) throw new Error(`Still unpaid here: ${said}`);
    return said;
  }, page);
}
