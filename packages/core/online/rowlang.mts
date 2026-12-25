import { type Page } from "@playwright/test";
import { PHONE, type World, look, note, openPage, step } from "./base.mts";
import { makeCompany, openMember, writeCourse } from "./company.mts";
import { companyPages } from "./rowended.mts";

const FRENCH = /\b(?:Aujourd’hui|Continuer|Donner|Personnes|Cours|Formations|Réglages|Connexion|Retour|votre|équipe|avec|pour les)\b/gu;

/** Somebody with a French phone who picked English, on every kind of page. */
export async function rowlang(world: World) {
  const company = await makeCompany(), trainingId = await writeCourse(company.organizationId);
  const french = { ...PHONE, locale: "fr-FR" };
  const { context, page } = await openMember(world, company, "owner", french);
  const read = async (one: Page) => { await one.waitForTimeout(1500); return { french: ((await one.locator("body").innerText()).match(FRENCH) ?? []).slice(0, 5), lang: await one.locator("html").getAttribute("lang") }; };
  await step("lang", "Before anything is picked, a French phone reads French", async () => {
    await page.goto(`/c/${company.address}`); const said = await read(page); await look(page, "lang-first");
    return JSON.stringify(said);
  }, page);
  await step("lang", "English picked in the account's menu", async () => {
    const got = page.getByRole("button", { name: /^(?:Got it|Compris|J’ai compris)/u }); if (await got.count()) await got.click();
    await page.getByRole("button", { name: /Paula Nunes/u }).first().click(); await page.waitForTimeout(700); await look(page, "lang-menu", { full: false });
    await page.getByRole("menuitem", { name: /^(?:Langue|Language)/u }).click(); await page.waitForTimeout(700); await look(page, "lang-sheet", { full: false });
    await page.getByRole("dialog").getByRole("button", { name: /^English/u }).click(); await page.waitForTimeout(5000);
    await look(page, "lang-picked"); const said = await read(page);
    if (said.lang !== "en" || said.french.length) throw new Error(JSON.stringify(said));
    return `${new URL(page.url()).pathname.replace(company.address, "…")} ${JSON.stringify(said)}`;
  }, page);
  await step("lang", "Then every page of the company, and the public ones, by addresses that name no language", async () => {
    const paths = [...companyPages(trainingId).map((path) => `/c/${company.address}${path}`), "/pricing", "/privacy", "/docs", "/start", "/new", "/terms"], wrong: string[] = [], queue = [...paths];
    await Promise.all(Array.from({ length: 5 }, async () => {
      const tab = await openPage(world, context, "lang");
      for (let path = queue.shift(); path !== undefined; path = queue.shift()) { await tab.goto(path).catch(() => null); const said = await read(tab); if (said.lang !== "en" || said.french.length) wrong.push(`${path.replace(company.address, "…").replaceAll(trainingId, "…")} ${JSON.stringify(said)}`); }
    }));
    if (wrong.length) throw new Error(`${wrong.length} of ${paths.length}: ${wrong.join("; ")}`);
    return `${paths.length} pages, all in English`;
  });
  await step("lang", "What a button answers", async () => {
    await page.goto(`/c/${company.address}/courses/${trainingId}`);
    await page.getByRole("button", { name: "Give it to…" }).click(); await page.waitForTimeout(900);
    await page.getByRole("dialog").getByText(/^Everyone/u).first().click();
    await page.getByRole("button", { name: /^Give it to \d/u }).click();
    const said = await page.getByText(/^Given to|^Donné/u).first().innerText(); await look(page, "lang-answer");
    if (!said.startsWith("Given to")) throw new Error(said);
    return `“${said}”`;
  }, page);
  await step("lang", "Signed out on a French phone, English picked on the public page", async () => {
    const out = await (await context.browser()!).newContext({ ...french, baseURL: world.teams.base }); const visitor = await openPage(world, out, "visitor");
    await visitor.goto("/"); const before = await read(visitor); await look(visitor, "lang-public-french", { full: false });
    const pick = visitor.getByRole("link", { name: "English" }).or(visitor.getByRole("button", { name: "English" })).first();
    if (!(await pick.count())) { const menu = visitor.getByRole("button", { name: /langue|français|menu/iu }).first(); await menu.click(); await visitor.waitForTimeout(700); }
    await pick.click(); await visitor.waitForTimeout(2500);
    const after = await read(visitor); await look(visitor, "lang-public-english", { full: false });
    await visitor.goto("/pricing"); const later = await read(visitor);
    note("PUBLIC", before, after, later, visitor.url());
    if (before.lang !== "fr" || after.lang !== "en" || later.lang !== "en") throw new Error(JSON.stringify({ after, before, later }));
    return `first ${before.lang}, then ${after.lang}, and /pricing ${later.lang}`;
  });
}
