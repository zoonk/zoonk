import { LAPTOP, type World, look, step } from "./base.mts";
import { makeCompany, openMember, readLedger } from "./company.mts";
import { database } from "./sign-in.mts";

/** What the page says a month costs, against the ledger: with two people, then one more, then one fewer. No Stripe: its plan is written by hand. */
export async function row5month(world: World) {
  const { make } = await database();
  const company = await makeCompany();
  const { address, organizationId } = company;
  const { page } = await openMember(world, company, "owner", LAPTOP);
  // Some AI on the ledger, as the calls' own records would leave it.
  const { period } = await readLedger(organizationId);
  await make("brandCharges", { amountMicros: 3_754_500n, kind: "ai", occurredAt: new Date(), organizationId, periodId: period!.id, sourceKey: `made-up-${organizationId}`, work: "newLesson" });
  const says = async () => { await page.goto(`/c/${address}/settings/billing`); await page.waitForTimeout(1500); return (await page.locator("main").innerText()).replaceAll(/\s+/gu, " ").replace("Settings Plan and bills ", "").slice(0, 130); };
  await step("5", "The month with two people, one more, then one fewer", async () => {
    const said = [await says()];
    await page.goto(`/c/${address}/people/add`);
    await page.getByRole("textbox", { name: "Or paste their names" }).fill("Lia Torres, lia@finch.example");
    await page.getByRole("button", { name: "Continue" }).click();
    await page.waitForTimeout(1500);
    await look(page, "5-adding");
    await page.getByRole("button", { name: /^Add /u }).last().click();
    await page.waitForTimeout(3500);
    said.push(await says());
    await look(page, "5-month-three");
    await page.getByRole("main").getByText(/people$/u).first().click().catch(() => null);
    await page.waitForTimeout(1200);
    await look(page, "5-month-people");
    await page.goto(`/c/${address}/people`);
    await page.getByRole("link", { name: /Lia Torres/u }).click();
    await page.getByRole("button", { name: /^More about Lia/u }).click();
    await page.getByRole("menuitem", { name: "Take out" }).click();
    await page.getByRole("button", { name: "Take them out" }).click();
    await page.waitForTimeout(3000);
    said.push(await says());
    return said.join(" | ");
  }, page);
}
