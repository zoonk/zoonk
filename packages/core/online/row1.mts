import { type Page } from "@playwright/test";
import { LAPTOP, type Person, type World, look, note, openPerson, step } from "./base.mts";
import { HEAVY, TURNING, payFor, tag, writeCourse } from "./company.mts";
import { payOnStripe } from "./stripe.mts";
import { database, signInOnScreen } from "./sign-in.mts";

export async function answerCourse(page: Page, address: string, row = "1") {
  await page.goto(`/c/${address}`);
  await look(page, `${row}-colleague-today`);
  await page.getByRole("link", { name: "Start" }).first().click();
  await page.getByRole("button", { name: "Got it" }).click();
  await look(page, `${row}-lesson-opens`);
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByText(HEAVY.question).waitFor();
  await page.getByRole("radio", { name: HEAVY.right }).click();
  await page.getByRole("button", { name: "Check" }).click();
  await page.getByText(HEAVY.reason).waitFor();
  await look(page, `${row}-lesson-answered`);
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await look(page, `${row}-lesson-end`);
  await page.getByRole("link", { name: "Next lesson" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("radio", { name: TURNING.right }).click();
  await page.getByRole("button", { name: "Check" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("heading", { name: /You finished/u }).waitFor();
  await look(page, `${row}-course-end`);
}

/** Opens a company through the screens, from wherever a signed-in person has the "Your company" page. */
export async function nameCompany(page: Page, company: string, row: string) {
  await page.getByRole("button", { name: "We don’t have one" }).click();
  const dialog = page.getByRole("dialog", { name: "Company name" });
  await dialog.getByRole("textbox").fill(company);
  await dialog.getByRole("button", { name: "Save" }).click();
  await look(page, `${row}-company-facts`);
  await page.getByRole("button", { name: "Continue" }).click();
}

export async function row1(world: World) {
  const id = tag(), company = `Finch ${id}`;
  const owner = await openPerson(world, "Paula Nunes");
  const { page } = owner;
  let address = "", organizationId = "", link = "";
  const { db, foundRow } = await database();

  if (!(await step("1", "The public page opens, a sentence in the box shows something to try", async () => {
    await page.goto("/");
    await look(page, "1-home", { full: false });
    await page.getByRole("textbox", { name: "Our team needs" }).first().fill("to calm angry customers");
    await page.getByRole("button", { name: "See it" }).first().click();
    await page.getByRole("heading", { level: 1, name: "Calm angry customers" }).waitFor();
    await look(page, "1-tried");
  }, page))) return;

  if (!(await step("1", "Signing in on our API's page with a code, and back to where they were", async () => {
    await page.getByRole("link", { name: "Give it to my team" }).click();
    const how = await signInOnScreen(world, page, { email: `paula@finch-${id}.test`, name: "Paula Nunes" }, "1-owner");
    await look(page, "1-back-from-login");
    return `${how}, at ${new URL(page.url()).pathname}${new URL(page.url()).search}`;
  }, page))) return;

  if (!(await step("1", "The company opens", async () => {
    await nameCompany(page, company, "1");
    await page.waitForURL(/\/c\//u);
    address = /\/c\/([^/?]+)/u.exec(page.url())![1]!;
    ({ organizationId } = foundRow(await db.query.teamsCompanies.findFirst({ where: { address } })));
    await look(page, "1-first-thing");
    return new URL(page.url()).pathname.replace(address, "…");
  }, page))) return;

  await step("1", "Their first day, with nothing in it: Today, courses, people, required, practice, results", async () => {
    const said: string[] = [];
    for (const path of ["", "/courses", "/people", "/required", "/practice", "/results", "/first-month", "/settings"]) {
      const response = await page.goto(`/c/${address}${path}`);
      await look(page, `1-empty${path.replaceAll("/", "-") || "-today"}`);
      said.push(`${path || "/"} ${response?.status()}`);
    }
    return said.join(", ");
  }, page);

  const paid = await step("1", "Adding a card on Stripe's page, and the plan is on when they come back", async () => {
    await page.goto(`/c/${address}/settings/billing`);
    await look(page, "1-billing-before");
    await payOnStripe(page, "1");
    return new URL(page.url()).pathname.replace(address, "…");
  }, page);
  if (!paid) { await payFor(organizationId); note("the plan was written by hand, so the row could go on"); }

  if (!(await step("1", "The link for colleagues", async () => {
    await page.goto(`/c/${address}/people/link`);
    await look(page, "1-link-before");
    await page.getByRole("button", { name: "Make the link" }).click();
    link = /https?:\/\/\S+/u.exec(await page.getByText(/\/j\//u).first().innerText())?.[0] ?? "";
    await look(page, "1-link");
    if (new URL(link).origin !== world.teams.base) throw new Error(`The link is for another address: ${new URL(link).host}`);
  }, page))) return;

  const colleague: Person = await openPerson(world, "Noah Reyes");
  if (!(await step("1", "A colleague opens the link on their phone, signs in and asks to join", async () => {
    await colleague.page.goto(new URL(link).pathname);
    await look(colleague.page, "1-joining");
    const login = colleague.page.getByRole("link", { name: /log in|continue|join|account/iu }).or(colleague.page.getByRole("button", { name: /log in|continue|join/iu })).first();
    await login.click();
    await signInOnScreen(world, colleague.page, { email: `noah@finch-${id}.test`, name: "Noah Reyes" }, "1-colleague");
    await look(colleague.page, "1-joining-signed-in");
    const ask = colleague.page.getByRole("button", { name: "Ask to join" });
    const name = colleague.page.getByRole("textbox", { name: /name/iu });
    if (await name.count()) if (!(await name.first().inputValue())) await name.first().fill("Noah Reyes");
    await ask.click();
    await colleague.page.waitForURL(/\/waiting/u);
    await look(colleague.page, "1-waiting");
  }, colleague.page))) return;

  if (!(await step("1", "The owner lets them in", async () => {
    await page.goto(`/c/${address}/people`);
    await look(page, "1-people-one-waits");
    await page.getByRole("link", { name: /wants to join/u }).click();
    await look(page, "1-people-waiting");
    await page.getByRole("button", { name: /^Let in /u }).click();
    await page.getByText("Nobody is waiting").waitFor();
    await page.goto(`/c/${address}/people`);
    await page.getByRole("link", { name: /Noah Reyes/u }).waitFor();
    await look(page, "1-people");
  }, page))) return;

  const trainingId = await writeCourse(organizationId);
  if (!(await step("1", "The owner gives a course", async () => {
    await page.goto(`/c/${address}/courses/${trainingId}`);
    await look(page, "1-course");
    await page.getByRole("button", { name: "Give it to…" }).click();
    await page.waitForTimeout(700);
    await look(page, "1-give", { full: false });
    const all = page.getByRole("dialog").getByText(/^Everybody|^Everyone/u).first();
    const noah = page.getByRole("dialog").getByText("Noah Reyes").first();
    await ((await noah.isVisible()) ? noah : all).click();
    await look(page, "1-give-picked", { full: false });
    await page.getByRole("button", { name: /^Give it to (?!…)/u }).last().click();
    await page.getByText(/^Given to/u).first().waitFor();
    await look(page, "1-given");
  }, page))) return;

  await step("1", "The colleague plays the course on a phone, to its end", async () => answerCourse(colleague.page, address), colleague.page);

  const laptop = await openPerson(world, "Paula Nunes, laptop", { ...LAPTOP, storageState: await owner.context.storageState() });
  await step("1", "The owner sees that it's finished", async () => {
    await laptop.page.goto(`/c/${address}/courses/${trainingId}/people`);
    await look(laptop.page, "1-finished-course");
    await laptop.page.goto(`/c/${address}/people`);
    await laptop.page.getByRole("link", { name: /Noah Reyes/u }).first().click();
    await laptop.page.getByText("Safe lifting").first().waitFor();
    await laptop.page.getByRole("img", { name: "Done" }).first().waitFor();
    await look(laptop.page, "1-finished-person");
    for (const path of ["", "/results", "/courses", "/settings/billing"]) { await laptop.page.goto(`/c/${address}${path}`); await look(laptop.page, `1-laptop${path.replaceAll("/", "-") || "-today"}`); }
  }, laptop.page);

  await step("1", "Each page again, five times, for its time", async () => {
    for (let n = 0; n < 5; n += 1) for (const path of ["", "/courses", "/people", "/results", "/settings/billing"]) await laptop.page.goto(`/c/${address}${path}`);
    for (let n = 0; n < 5; n += 1) { await colleague.page.goto(`/c/${address}`); await colleague.page.goto(`/c/${address}/courses`); }
  });
}
