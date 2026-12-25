import { type Page } from "@playwright/test";
import { LAPTOP, type World, fact, look, note, openBrowser, openPage, pause, step } from "./base.mts";
import { makeCompany, openMember } from "./company.mts";
import { invoke } from "./row7.mts";
import { fillOnStripe, payOnStripe } from "./stripe.mts";
import { database } from "./sign-in.mts";

const NAMES = ["Ana Lima", "Bea Costa", "Caio Prado", "Dan Cho", "Eva Moss", "Fay Reed", "Gil Stone", "Hal Webb", "Ida Berg", "Jon Pike", "Kay Lunt"];

/** A plan's whole life with cards: canceled, closed, opened again, sold again, and a last bill nobody could collect. `BR` in reais. */
export async function rowlife(world: World, { country = "US" }: Record<string, string> = {}) {
  const { db } = await database();
  await openBrowser();
  const make = async () => {
    const company = await makeCompany({ country, pays: false, people: { owner: ["Paula Nunes", "owns"], worker: ["Noah Reyes", "learns"] }, ...(country === "BR" ? { region: "SP", timeZone: "America/Sao_Paulo" } : {}) });
    const { page } = await openMember(world, company, "owner", LAPTOP);
    const at = (path = "") => `/c/${company.address}${path}`;
    const read = async () => { await page.goto(at("/settings/billing")); await page.waitForTimeout(3000); return (await page.locator("main").innerText()).replaceAll(/\s+/gu, " ").replace("Settings Plan and bills ", "").slice(0, 330); };
    const press = async (name: string | RegExp) => page.getByRole("main").getByRole("button", { name }).first().click();
    const yes = async (name: string) => { await page.getByRole("alertdialog").getByRole("button", { exact: true, name }).click(); await page.waitForTimeout(6000); };
    const addMany = async () => {
      await page.goto(at("/people/add"));
      await page.getByRole("textbox", { name: "Or paste their names" }).fill(NAMES.map((name) => `${name}, ${name.toLowerCase().replace(" ", ".")}@finch.example`).join("\n"));
      await page.getByRole("button", { name: "Continue" }).click();
      await page.getByRole("button", { name: /^(?:Add|Update) (?!people)/u }).last().click();
      await page.waitForTimeout(5000);
    };
    const close = async () => { await page.goto(at("/settings/data")); await press("Close the account"); await look(page, "life-close-asks", { full: false }); await yes("Close the account"); };
    return { ...company, addMany, at, close, page, press, read, yes };
  };

  const first = await make();
  const go = (words: string, run: () => Promise<string | void>, page: Page = first.page) => step("life", `${country}: ${words}`, run, page);
  if (!(await go("a card for two people, then eleven more", async () => {
    await first.page.goto(first.at("/settings/billing")); await look(first.page, "life-offer");
    await payOnStripe(first.page, "life");
    const before = await first.read(); await first.addMany(); const after = await first.read(); await look(first.page, "life-thirteen");
    return `${before} | ${after}`;
  }))) return;
  await go("canceled, and what the page says until its last day", async () => {
    await first.press("Cancel the plan"); await look(first.page, "life-cancel-asks", { full: false }); await first.yes("Cancel the plan");
    const said = await first.read(); await look(first.page, "life-canceled"); return said;
  });
  await go("the account closed: the plan ends today, with its last bill", async () => {
    await first.close(); await look(first.page, "life-closed-data");
    const said = await first.read(); await look(first.page, "life-closed-billing");
    await first.page.goto(first.at()); await first.page.waitForTimeout(2000); await look(first.page, "life-closed-today");
    return `${said} | Today: ${(await first.page.locator("main").innerText()).replaceAll(/\s+/gu, " ").slice(0, 200)}`;
  });
  await go("what a colleague sees of a closed company", async () => {
    const worker = await openMember(world, first, "worker");
    await worker.page.goto(first.at()); await worker.page.waitForTimeout(2500); await look(worker.page, "life-closed-colleague");
    return (await worker.page.locator("body").innerText()).replaceAll(/\s+/gu, " ").slice(0, 220);
  });
  await go("opened again", async () => {
    await first.page.goto(first.at("/settings/billing")); await first.press("Open it again"); await first.page.waitForTimeout(4000);
    const said = await first.read(); await look(first.page, "life-open-again"); return said;
  });
  await go("a second card on the same day", async () => {
    await first.page.goto(first.at("/settings/billing"));
    if (!(await first.page.getByRole("button", { name: "Add a card" }).count())) return `it isn't offered today: ${await first.read()}`;
    await payOnStripe(first.page, "life-again");
    const said = await first.read(); await look(first.page, "life-second-card"); return said;
  });

  const second = await make();
  const stripe = async () => { note("OUR JOB", await invoke(world, "company-bills")); await pause(20_000); };
  await go("a card that's taken, and refused when it's charged: the last bill isn't paid", async () => {
    await second.page.goto(second.at("/settings/billing"));
    await payOnStripe(second.page, "life-bad", "4000000000000341");
    await second.addMany(); await second.close();
    let said = "";
    for (let n = 0; n < 6; n += 1) { said = await second.read(); if (said.includes("Not paid")) break; await stripe(); }
    await look(second.page, "life-unpaid");
    if (!said.includes("Not paid")) throw new Error(`It never says so: ${said}`);
    return said;
  }, second.page);
  await go("“Pay” opens Stripe's page, a good card pays it, and it's gone from the page", async () => {
    const link = second.page.getByRole("link", { name: /^Pay the bill/u });
    const paying = await openPage(world, second.page.context(), "paying");
    await paying.goto((await link.getAttribute("href"))!); await paying.waitForTimeout(6000);
    await look(paying, "life-pay-page", { full: false });
    if (!/stripe\.com$/u.test(new URL(paying.url()).hostname) || !/test|sandbox/iu.test(await paying.locator("body").innerText())) throw new Error("This isn't Stripe's test page, so nothing was typed");
    await fillOnStripe(paying, "life-pay", "4242424242424242");
    await paying.waitForTimeout(9000); await look(paying, "life-pay-done", { full: false });
    let said = "";
    for (let n = 0; n < 6; n += 1) { said = await second.read(); if (!said.includes("Not paid")) break; await stripe(); }
    await look(second.page, "life-pay-after");
    if (said.includes("Not paid")) throw new Error(`Still unpaid here: ${said}`);
    return said;
  }, second.page);
  note("PLANS", await db.query.subscriptions.findMany({ where: { referenceId: { in: [first.organizationId, second.organizationId] } } }));
  fact("life", `UNTRIED\t${country}: replacing a card on a plan's last day and a month that ends, since no clock can be moved on the test version`);
}
