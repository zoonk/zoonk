// people.mts [name…]: people doing their job with clicks. A picture for each step, the presses, and how long each took.
import { db, foundRow, tables } from "../../../packages/db/src/index";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { type Browser, type BrowserContext, type Locator, type Page, chromium } from "@playwright/test";
import { auth } from "../../../packages/auth/src/testing";

const world = JSON.parse(readFileSync(join(import.meta.dirname, "world.json"), "utf8"));
const { facts } = world;
const out = resolve(import.meta.dirname, "../../../walk-out/people");
await mkdir(out, { recursive: true });
const F = "/c/finch-home";
const PHONE = { hasTouch: true, isMobile: true, viewport: { height: 844, width: 390 } }, OLD = { hasTouch: true, isMobile: true, viewport: { height: 640, width: 360 } }, LAPTOP = { viewport: { height: 900, width: 1440 } };
type Step = { did: string; failed?: string; h1: string; ms: number; picture: string; presses: number; url: string };
const report: Record<string, { presses: number; steps: Step[] }> = {};

class Walk {
  presses = 0; steps: Step[] = [];
  constructor(readonly name: string, readonly page: Page) { page.on("pageerror", (error) => console.log(`::warning::${name} BROKEN PAGE ${page.url().replace(world.base, "")}: ${String(error).slice(0, 300)}`)); }
  async press(target: Locator) { this.presses += 1; await target.first().click({ timeout: 9000 }); }
  async type(target: Locator, words: string) { this.presses += 1; await target.first().fill(words, { timeout: 9000 }); }
  async go(path: string) { await this.page.goto(new URL(path, world.base).toString(), { waitUntil: "load", timeout: 30_000 }); }
  /** What somebody does, then what they see. */
  async step(did: string, run: () => Promise<unknown>, page = this.page) {
    const from = Date.now(); let failed: string | undefined;
    try { await run(); } catch (error) { failed = String(error).replaceAll(/\u001b\[[\d;]*m/g, "").slice(0, 500); }
    await page.waitForLoadState("networkidle", { timeout: 4000 }).catch(() => null);
    await page.waitForTimeout(450);
    const ms = Date.now() - from, picture = `${this.name}-${String(this.steps.length + 1).padStart(2, "0")}.png`;
    await page.screenshot({ animations: "disabled", path: join(out, picture) }).catch(() => null);
    const h1 = await page.locator("h1").first().innerText({ timeout: 800 }).catch(() => "");
    this.steps.push({ did, h1, ms, picture, presses: this.presses, url: page.url().replace(world.base, ""), ...(failed && { failed }) });
    console.log(`${failed ? "::warning::" : ""}${this.name} ${this.steps.length}. ${did}${failed ? ` FAILED ${failed.split("\n")[0]!.slice(0, 200)}` : ""}`);
    return !failed;
  }
}

const b = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: typeof name === "string" });
const l = (page: Page, name: string | RegExp) => page.getByRole("link", { name });
const either = (page: Page, name: string | RegExp) => b(page, name).or(page.getByRole("link", { name, exact: typeof name === "string" }));
async function newPerson(name: string) {
  const tag = randomUUID().slice(0, 8), email = `walk-${tag}@zoonk.test`;
  const { headers } = await auth.api.signUpEmail({ body: { email, name, password: "password123", username: `w_${tag}` }, returnHeaders: true });
  return { email, cookies: headers.getSetCookie().map((entry) => { const [pair = ""] = entry.split(";"); const at = pair.indexOf("="); return { domain: "localhost", httpOnly: entry.includes("HttpOnly"), name: pair.slice(0, at), path: "/", value: pair.slice(at + 1) }; }) };
}

/** Whatever language a lesson is in: picks an answer when there is one, and presses the bar's main action. */
async function playLesson(walk: Walk, { wrongTimes = 0, title }: { title: string; wrongTimes?: number }) {
  const { page } = walk; let wrong = 0, last = "";
  for (let screen = 0; screen < 24; screen += 1) {
    if (!/\/learn\//u.test(page.url())) return;
    const radios = page.getByRole("radio"); const main = page.locator("[data-walk-main]");
    // The widest button at the foot of the screen, whatever language it speaks.
    await page.waitForFunction(() => {
      for (const old of document.querySelectorAll("[data-walk-main]")) old.removeAttribute("data-walk-main");
      const foot = [...document.querySelectorAll<HTMLElement>("button, a")].filter((e) => { const box = e.getBoundingClientRect(); return /\p{L}/u.test(e.textContent ?? "") && box.width > 120 && box.bottom <= innerHeight && box.top > innerHeight - 170 && e.closest("nav") === null && e.getAttribute("aria-busy") !== "true"; });
      const widest = foot.toSorted((a, z) => z.getBoundingClientRect().top - a.getBoundingClientRect().top || z.getBoundingClientRect().width - a.getBoundingClientRect().width)[0];
      widest?.setAttribute("data-walk-main", "");
      return Boolean(widest);
    }, undefined, { timeout: 6000 }).catch(() => null);
    const words = (await main.innerText({ timeout: 6000 }).catch(() => "")).trim();
    const isQuestion = (await radios.count()) > 0 && !(await radios.first().isDisabled().catch(() => true));
    if (isQuestion && !(await page.getByRole("radio", { checked: true }).count())) {
      const isWrong = wrong < wrongTimes; if (isWrong) wrong += 1;
      const right = page.getByRole("radio", { name: /hoy mismo|today|hoje|Ask for|policy|second person|the day/iu });
      const pick = (await right.count()) ? (isWrong ? page.getByRole("radio").filter({ hasNot: right }).and(page.getByRole("radio", { name: /viernes|Friday|sexta|alone/iu })).first() : right.first()) : isWrong ? radios.last() : radios.first();
      const ok = await walk.step(`${title}: ${isWrong ? "picks a wrong answer" : "picks an answer"}`, async () => { await walk.press(pick); }); if (!ok) return;
      await walk.step(`${title}: checks it`, () => walk.press(main));
      continue;
    }
    if (!words) { await walk.step(`${title}: nothing to press`, async () => { throw new Error("no main action on this screen"); }); return; }
    const mark = `${page.url()} ${(await page.locator("main, body").first().innerText().catch(() => "")).slice(0, 400)}`;
    if (mark === last) { await walk.step(`${title}: stuck on “${words}”`, async () => { throw new Error("the same screen after pressing"); }); return; }
    last = mark;
    if (!(await walk.step(`${title}: “${words}”`, () => walk.press(main)))) return;
  }
}

async function payFor(name: string) {
  const { id } = foundRow(await db.query.organizations.findFirst({ where: { kind: "teams", name } }));
  await db.insert(tables.subscriptions).values({ periodEnd: new Date(Date.now() + 20 * 864e5), periodStart: new Date(Date.now() - 10 * 864e5), plan: "teams", provider: "stripe", referenceId: id, status: "active", stripeSubscriptionId: `sub_${randomUUID()}` });
}

type Journey = { run: (walk: Walk, tools: { browser: Browser; context: BrowserContext }) => Promise<void>; view: object; who?: string };
const journeys: Record<string, Journey> = {
  "1-owner": { view: PHONE, run: async (walk, { browser, context }) => {
    const { page } = walk; const company = `Bela Casa ${randomUUID().slice(0, 4)}`;
    await walk.step("Opens the site", () => walk.go("/"));
    await walk.step("Types what the team needs", async () => { await walk.type(page.getByRole("textbox", { name: "Our team needs" }), "to calm angry customers"); });
    await walk.step("See it", () => walk.press(b(page, "See it")));
    await walk.step("Answer Diane", () => walk.press(b(page, "Answer Diane")));
    await walk.step("Writes to her (AI is off here, so nobody answers)", async () => { await walk.type(page.getByRole("textbox"), "I’m so sorry. When do you need it by?"); await walk.press(b(page, "Send")); });
    await walk.step("Goes back", () => page.goBack());
    // The login is our other app's, which this walk doesn't serve: it's read where it asks to come back.
    const asked = page.waitForRequest((request) => new URL(request.url()).pathname === "/auth/login", { timeout: 15_000 });
    await walk.step("Give it to my team", () => walk.press(l(page, "Give it to my team")));
    const back = new URL(new URL((await asked).url()).searchParams.get("redirectTo") ?? "").searchParams.get("next") ?? "/new";
    await context.addCookies((await newPerson("Bela Nunes")).cookies as never);
    await walk.step("Comes back signed in", async () => { await walk.go(back).catch(() => walk.go(back)); });
    if (await b(page, "Continue").isEnabled().catch(() => false)) await walk.step("Mistake: Continue with nothing", () => walk.press(b(page, "Continue")));
    await walk.step("Mistake: an address that isn’t there", async () => { await walk.type(page.getByRole("textbox"), "bela-casa.invalid"); await walk.press(b(page, "Continue")); });
    await walk.step("Writes the name instead", async () => { const asked = page.getByRole("dialog", { name: "Company name" }); if (!(await asked.isVisible())) await walk.press(b(page, "We don’t have one")); await walk.type(asked.getByRole("textbox"), company); await walk.press(asked.getByRole("button", { name: "Save" })); });
    await walk.step("Continue", () => walk.press(b(page, "Continue")));
    await walk.step("Says how many they are", () => walk.type(page.getByRole("textbox", { name: /How many/u }), "8"));
    await page.mouse.wheel(0, 300);
    await walk.step("Bring your team in", () => walk.press(b(page, "Bring your team in")));
    await payFor(company).catch(() => null);
    await walk.step("The card went through, and they’re back", () => page.reload());
    await walk.step("Make the link", () => walk.press(b(page, "Make the link")));
    const link = /https?:\/\/\S+/u.exec(await page.getByText(/\/j\//u).first().innerText().catch(() => ""))?.[0];
    if (link) for (const name of ["Beto Lima", "Lia Torres"]) {
      const phone = await browser.newContext(PHONE); await phone.addCookies((await newPerson(name)).cookies as never); const theirs = await phone.newPage();
      await walk.step(`${name} opens it on their phone`, async () => { await theirs.goto(world.base + new URL(link).pathname); }, theirs);
      await walk.step(`${name} asks to join`, () => theirs.getByRole("button", { name: "Ask to join" }).click({ timeout: 8000 }), theirs);
      await phone.close();
    }
    const address = new URL(page.url()).pathname.split("/")[2];
    await walk.step("Opens Today", () => walk.go(`/c/${address}`));
    await walk.step("Who wants to join", () => walk.press(l(page, /join/iu)));
    await walk.step("Lets both in", () => walk.press(b(page, /^Let (all|both)/u)));
    await walk.step("Opens Practice to see who’s done", () => walk.go(`/c/${address}/people`));
  } },
  "2-first-day": { view: PHONE, run: async (walk) => {
    const { page } = walk;
    await walk.step("Opens the invitation", () => walk.go(`/i/${facts.newInvite ?? facts.invite}`));
    await walk.step("Start", () => walk.press(b(page, "Start")));
    await walk.step("Reads what the company sees, or Today", async () => { await page.mouse.wheel(0, 600); });
    if (await b(page, "Got it").isVisible().catch(() => false)) await walk.step("Got it", () => walk.press(b(page, "Got it")));
    await walk.step("Back at the top of Today", async () => { await page.mouse.wheel(0, -900); });
    const first = page.getByRole("main").getByRole("button", { name: "Start" }).or(page.getByRole("main").getByRole("link", { name: "Start" })).first();
    if (await first.isVisible().catch(() => false)) { await walk.step("Starts what’s first", () => walk.press(first)); await playLesson(walk, { title: "First lesson", wrongTimes: 1 }); }
    await walk.step("Goes to Today", () => walk.go(F));
    await walk.step("Opens the first month", () => walk.go(`${F}/first-month`));
    const tick = page.getByRole("main").getByRole("checkbox").or(page.getByRole("main").getByRole("button", { name: /done|did it/iu })).first();
    if (await tick.isVisible().catch(() => false)) await walk.step("Says one thing is done", () => walk.press(tick));
    await walk.step("Looks at tomorrow", async () => { await page.mouse.wheel(0, 700); });
  } },
  "3-lead": { view: LAPTOP, who: "leo", run: async (walk) => {
    const { page } = walk;
    await walk.step("Opens Today", () => walk.go(F));
    await walk.step("My team", () => walk.press(l(page, "My team")));
    await walk.step("Changes the message", () => walk.press(b(page, "Change the message")));
    await walk.step("Writes their own", () => walk.type(page.getByRole("textbox", { name: "Message" }), "Hi! Refunds is for Monday. Want an hour off the phones for it?"));
    await walk.step("Sends it", () => walk.press(b(page, /^Send/u)));
    await walk.step("Opens Marcus", () => walk.press(l(page, /Marcus Lee/u)));
    await walk.step("More about Refunds", () => walk.press(b(page, /More about Refunds/u)));
    await walk.step("Change the day", () => walk.press(page.getByRole("menuitem", { name: "Change the day" })));
    await walk.step("Mistake: picks no date", () => walk.press(page.getByRole("radiogroup").getByText("No date", { exact: true })));
    await walk.step("Picks this week instead", () => walk.press(page.getByRole("dialog").getByText("This week", { exact: true })));
    await walk.step("Saves", () => walk.press(b(page, "Save")));
    await walk.step("Back to the team", () => walk.press(l(page, "My team")));
    await walk.step("Opens what Nina wants to show", () => walk.press(l(page, /wants to show you/u)));
    await walk.step("Goes back to where it was opened", () => walk.press(l(page, /^(Back to )?My team/u).first()));
    await walk.step("Opens it again", () => walk.press(l(page, /wants to show you/u)));
    await walk.step("Says one thing back", async () => { await walk.press(b(page, /Say|Answer|line|Friday/u)); });
  } },
  "4-hr": { view: LAPTOP, who: "maya", run: async (walk) => {
    const { page } = walk;
    const teams = ["Support", "Warehouse", "Shops"], first = ["Ana", "Ben", "Cora", "Dev", "Eli", "Fay", "Gus", "Hana", "Ian", "Joy"], last = ["Abbott", "Brooks", "Chen", "Diaz", "Evans", "Flores"];
    const rows = Array.from({ length: 60 }, (_, i) => [`${first[i % 10]} ${last[Math.floor(i / 10)]}`, i === 7 ? "gus.brooks@finch" : `${first[i % 10]}.${last[Math.floor(i / 10)]}@finch.example`.toLowerCase(), i === 20 ? "Suport" : teams[i % 3], "2026-11-02"]);
    rows[31] = ["Dan Cho", "dan.cho@finch.example", "Warehouse", "2025-12-20"]; rows[42] = [...rows[41]!];
    const csv = [["Employee", "Work email", "Department", "Start date"], ...rows].map((r) => r.join(",")).join("\n");
    await walk.step("Opens People", () => walk.go(`${F}/people`));
    await walk.step("Add people", () => walk.press(either(page, "Add people")));
    await walk.step("Sends the payroll file: 60 people, three mistakes", async () => { walk.presses += 1; await page.locator("input[type=file]").first().setInputFiles({ buffer: Buffer.from(csv), mimeType: "text/csv", name: "payroll.csv" }); await page.waitForURL(/people\/add\//u, { timeout: 15_000 }); });
    for (let doubt = 0; doubt < Math.min(4, await page.getByRole("radio", { name: "Yes", exact: true }).count()); doubt += 1) await walk.step("Answers if it’s the same person", () => walk.press(page.getByRole("radiogroup").nth(doubt).getByText(doubt === 0 ? "Yes" : "No", { exact: true })));
    await walk.step("Reads the rest of the list", async () => { await page.mouse.wheel(0, 900); });
    await walk.step("Adds everybody", () => walk.press(b(page, /^(Add|Update) /u)));
    await walk.step("Sees the people", () => walk.go(`${F}/people`));
    await walk.step("Opens Courses", () => walk.press(l(page, "Courses")));
    await walk.step("Opens Safe lifting", () => walk.press(l(page, /Safe lifting/u)));
    await walk.step("Give", () => walk.press(b(page, /^Give( it to…)?$/u)));
    await walk.step("Mistake: picks everyone", () => walk.press(page.getByRole("dialog").getByText("Everyone", { exact: true })));
    await walk.step("Two teams instead", async () => { await walk.press(page.getByRole("dialog").getByText("Everyone", { exact: true })); for (const team of ["Shops", "Support"]) await walk.press(page.getByRole("dialog").getByText(team, { exact: true })); });
    await walk.step("Picks the day", () => walk.press(page.getByRole("dialog").getByText("This week", { exact: true })));
    await walk.step("Gives it", () => walk.press(b(page, /^Give it/u)));
    await walk.step("Opens the records", () => walk.go(`${F}/required/inspector`));
    await walk.step("Looks for Grace, who left on Friday", async () => { await walk.go(`${F}/people`); await walk.type(page.getByRole("textbox", { name: /Search/u }).or(page.getByRole("searchbox")), "Grace"); await page.waitForTimeout(900); await walk.press(l(page, /Grace Osei/u)); await page.waitForURL(/people\/[\da-f-]{36}/u, { timeout: 8000 }); });
    await walk.step("More about her", () => walk.press(b(page, /^More about Grace/u)));
    await walk.step("Take out, to set their last day", () => walk.press(page.getByRole("menuitem", { name: "Take out" })));
    await walk.step("Closes it: it was somebody else", () => page.keyboard.press("Escape"));
  } },
  "5-sales": { view: PHONE, who: "nina", run: async (walk) => {
    const { page } = walk;
    await walk.step("Opens Practice", () => walk.go(`${F}/practice`));
    await walk.step("Opens the torn sofa", () => walk.press(l(page, /The sofa arrived torn/u)));
    await walk.step("Chats", () => walk.press(b(page, /chat|Start|Answer/iu)));
    await walk.step("Writes a first line (AI is off here)", async () => { await walk.type(page.getByRole("textbox"), "I’m so sorry. When do you need it by?"); await walk.press(b(page, "Send")); });
    await walk.step("Opens yesterday’s, which ended", () => walk.go(`${F}/practice/run/${facts.runs.lost ?? facts.runs.ended}`));
    await walk.step("Reads it all", async () => { await page.mouse.wheel(0, 900); });
    await walk.step("Goes back to the moment", () => walk.press(b(page, /moment|again/iu)));
    await walk.step("Mistake: leaves", () => page.goBack());
    await walk.step("Shows it to somebody", () => walk.go(`${F}/practice/run/${facts.runs.ended}/show`));
    await walk.step("Shows it to Leo", () => walk.press(b(page, /^Show it to|Show/u)));
  } },
  "6-warehouse": { view: OLD, who: "carla", run: async (walk, { browser }) => {
    const { page } = walk;
    await walk.step("Abre Hoy", () => walk.go(`/es${F}`));
    await walk.step("Opens the required course", () => walk.go(`/es${F}/learn/${facts.work.carlaLaw}`));
    await walk.step("Starts it", () => walk.press(page.locator("[data-slot=bottom-bar] a, [data-slot=bottom-bar] button")));
    for (let lesson = 0; lesson < 6 && /\/learn\//u.test(page.url()); lesson += 1) { const before = page.url(); await playLesson(walk, { title: `Lesson ${lesson + 1}`, wrongTimes: lesson === 0 ? 2 : 0 }); if (page.url() === before) break; }
    await walk.step("What’s left", () => walk.go(`/es${F}/finish/${facts.work.carlaLaw}`));
    await walk.step("Reads and signs", async () => { const box = page.getByRole("textbox"); if (await box.count()) await walk.type(box, "Carla Mendes"); await walk.press(page.locator("[data-slot=bottom-bar] button")); });
    await walk.step("Her certificates", () => walk.go(`/es${F}/courses/certificates`));
    const maya = await browser.newContext(LAPTOP); await maya.addCookies(world.cookies.maya); const office = await maya.newPage();
    await walk.step("The office sees it’s done", async () => { await office.goto(`${world.base}${F}/required/${facts.harassment}`); }, office);
    await maya.close();
  } },
  "7-inspector": { view: LAPTOP, run: async (walk) => {
    const { page } = walk;
    await walk.step("Opens the link", () => walk.go(facts.inspect));
    await walk.step("No name yet: there’s nothing to press", async () => { if (await b(page, "See the records").isEnabled()) throw new Error("it can be pressed with no name"); });
    await walk.step("Writes a name", async () => { await walk.type(page.getByLabel("Your name"), "Ines Duarte"); await walk.press(b(page, "See the records")); });
    await walk.step("Reads who took what", async () => { await page.mouse.wheel(0, 700); });
    await walk.step("Mistake: a code with a letter wrong", () => walk.go(`/certificate/${String(facts.proofCode).slice(0, -1)}X`));
    await walk.step("The code as printed", () => walk.go(`/certificate/${facts.proofCode}`));
  } },
  "8-unwatched": { view: PHONE, who: "grace", run: async (walk) => {
    const { page } = walk;
    await walk.step("Opens the company", () => walk.go(F));
    await walk.step("Opens a course", () => walk.go(`${F}/courses`));
    await walk.step("What the company sees", () => walk.go(`${F}/what-they-see`));
    await walk.step("Reads to the end", async () => { await page.mouse.wheel(0, 1500); });
    await walk.step("Their own Zoonk", async () => { await walk.go(`${F}/courses`); await page.getByText("Learn anything you want").first().scrollIntoViewIfNeeded(); });
    await walk.step("Their account", () => walk.press(b(page, /Grace|account/iu)));
    await walk.step("What the company sees, from the menu", () => walk.press(page.getByRole("menuitem", { name: /sees/u }).or(page.getByRole("link", { name: /sees$/u }))));
    await walk.step("Asks for their data: the public page", () => walk.go("/privacy"));
  } },
  "9-hr-keyboard": { view: LAPTOP, who: "maya", run: async (walk) => {
    const { page } = walk;
    /** Tab until the focus is on it, as somebody with no mouse does. */
    const reach = async (name: RegExp, key = "Enter") => {
      const passed: string[] = [];
      for (let tab = 0; tab < 170; tab += 1) {
        await page.keyboard.press("Tab"); walk.presses += 1;
        const now = await page.evaluate(() => { const e = document.activeElement as HTMLElement | null; const box = e?.getBoundingClientRect(); const style = e ? getComputedStyle(e) : null; return { name: (e?.getAttribute("aria-label") ?? (e as HTMLInputElement | null)?.labels?.[0]?.textContent ?? e?.textContent ?? "").replaceAll(/\s+/g, " ").trim().slice(0, 60), seen: Boolean(box && box.width > 0 && box.bottom > 0 && box.top < innerHeight), ring: Boolean(style && (style.boxShadow !== "none" || style.outlineStyle !== "none")) }; });
        passed.push(now.name);
        if (name.test(now.name)) { if (!now.seen) throw new Error(`“${now.name}” has the focus off the screen`); await page.screenshot({ path: join(out, `${walk.name}-focus-${walk.steps.length + 1}.png`) }); if (key) await page.keyboard.press(key); return; }
      }
      throw new Error(`Tab never reached ${name}: ${passed.slice(0, 40).join(" > ")}`);
    };
    await walk.step("Opens People", () => walk.go(`${F}/people`));
    await walk.step("Reaches Add people", () => reach(/^Add people/u));
    await walk.step("Pastes two names", async () => { await reach(/paste/iu, ""); await page.keyboard.type("Ivo Park, ivo.park@finch.example"); await page.keyboard.press("Enter"); await page.keyboard.type("Mia Sol, mia.sol@finch.example"); });
    await walk.step("Continue", () => reach(/^Continue/u));
    await walk.step("Adds them", () => reach(/^(Add|Update) \d/u));
    await walk.step("Opens a course", () => walk.go(`${F}/courses/${facts.lifting}`));
    await walk.step("Reaches Give", () => reach(/^Give( it to…)?$/u));
    await walk.step("Picks a team", () => reach(/Shops/u, "Space"));
    await walk.step("Gives it", () => reach(/^Give it(?! with)/u));
    await walk.step("Opens the records", () => walk.go(`${F}/required/inspector`));
    await walk.step("Corrects one", () => reach(/^Correct /u));
    await walk.step("Leaves with Escape", async () => { await page.keyboard.press("Escape"); await page.waitForTimeout(400); const back = await page.evaluate(() => document.activeElement?.getAttribute("aria-label") ?? document.activeElement?.textContent ?? ""); if (!/^Correct /u.test(back)) throw new Error(`the focus went to “${back.slice(0, 60)}”`); });
  } },
  // Presses a row the moment it shows, as somebody in a hurry does. Each has to open.
  "11-hurry": { view: LAPTOP, who: "maya", run: async (walk) => {
    const { page } = walk;
    const pages: [string, string, RegExp][] = [["Grace on People", `${F}/people`, /Grace Osei/u], ["a course on Courses", `${F}/courses`, /Safe lifting/u], ["a law on Required", `${F}/required`, /harassment/iu], ["a decision on Today", F, /asked to join/u], ["a page of Settings", `${F}/settings`, /Company|hours/iu]];
    for (const [what, path, row] of pages) for (const after of [0, 150, 600]) await walk.step(`Presses ${what}, ${after} ms after it shows`, async () => {
      await page.goto(world.base + path, { waitUntil: "commit" });
      const link = page.getByRole("main").getByRole("link", { name: row }).first();
      await link.waitFor({ timeout: 9000 }); await page.waitForTimeout(after);
      const from = new URL(page.url()).pathname, at = Date.now();
      await link.click({ timeout: 5000 });
      await page.waitForURL((url) => url.pathname !== from, { timeout: 8000, waitUntil: "commit" }).catch(() => { throw new Error("pressed, and nothing opened in 8 s"); });
      console.log(`  opened after ${Date.now() - at} ms`);
    });
  } },
  // What shows between a press and the page it leads to, on a slow phone line: never nothing.
  "12-waiting": { view: PHONE, who: "paula", run: async (walk, { context }) => {
    const { page } = walk; const C = "/c/clinica-ipe";
    const slow = await context.newCDPSession(page); await slow.send("Network.enable");
    const watch = async (what: string, press: () => Promise<unknown>) => {
      await slow.send("Network.emulateNetworkConditions", { downloadThroughput: 60_000, latency: 500, offline: false, uploadThroughput: 60_000 });
      const from = Date.now(); void press().catch(() => null); const blank: number[] = [];
      for (let shot = 0; shot < 14; shot += 1) {
        await page.waitForTimeout(120); const at = Date.now() - from;
        const seen = await page.evaluate(() => { const m = document.querySelector("main"); if (!m) return "no main"; const words = (m.innerText ?? "").trim().length, grey = m.querySelectorAll("[data-slot=skeleton]").length; return words || grey ? `${words} letters, ${grey} grey` : "NOTHING"; }).catch(() => "between pages");
        if (seen === "NOTHING") blank.push(at);
        await page.screenshot({ path: join(out, `12-waiting-${what}-${String(at).padStart(5, "0")}.png`) }).catch(() => null);
        console.log(`  ${what} ${at} ms: ${new URL(page.url()).pathname.replace(/[\da-f-]{36}/u, "id")} ${seen}`);
      }
      await slow.send("Network.emulateNetworkConditions", { downloadThroughput: -1, latency: 0, offline: false, uploadThroughput: -1 });
      await page.waitForLoadState("networkidle").catch(() => null); if (blank.length) throw new Error(`nothing on the page at ${blank.join(", ")} ms`);
    };
    await walk.step("Opens Add people", () => walk.go(`${C}/people/add`));
    await walk.step("Writes a name", () => walk.type(page.getByRole("textbox").last(), "Rita Prado, rita.prado@ipe.example"));
    await walk.step("Continue, on a slow line", () => watch("continue", () => page.getByRole("button", { name: /^Continue/u }).click()));
    await walk.step("Adds them, on a slow line", () => watch("add", () => page.getByRole("button", { name: /^(Add|Update)/u }).last().click()));
    await walk.step("Opens the company, on a slow line", () => watch("open", () => page.goto(world.base + C, { waitUntil: "commit" })));
  } },
  "10-first-day-heard": { view: PHONE, who: "noah", run: async (walk) => {
    const { page } = walk;
    for (const [name, path] of [["The invitation", `/i/${facts.invite}`], ["What the company sees", `${F}/what-they-see`], ["Today", F], ["The first month", `${F}/first-month`], ["A lesson", null]] as const) {
      await walk.step(name, async () => {
        await walk.go(path ?? `${F}/courses`); if (!path) { await l(page, /How we answer customers/u).first().click(); await page.waitForLoadState("networkidle").catch(() => null); }
        await page.waitForTimeout(800);
        await writeFile(join(out, `${walk.name}-${name.toLowerCase().replaceAll(/\W+/g, "-")}.txt`), await page.locator("body").ariaSnapshot());
      });
    }
  } },
};

const asked = process.argv.slice(2).filter(Boolean);
const browser = await chromium.launch();
const queue = Object.entries(journeys).filter(([name]) => asked.length === 0 || asked.some((one) => name.startsWith(one)));
// Whoever changes the same people goes after the others.
const late = new Set(["4-hr", "9-hr-keyboard"]);
const run = async ([name, { run: play, view, who }]: [string, Journey]) => {
  const context = await browser.newContext({ ...view, timezoneId: "America/New_York" });
  if (who) await context.addCookies(world.cookies[who]);
  const page = await context.newPage(); const walk = new Walk(name, page); page.setDefaultTimeout(9000);
  const errors: string[] = []; page.on("pageerror", (error) => errors.push(error.message.slice(0, 200))); page.on("response", (r) => { if (r.status() >= 500) errors.push(`${r.status()} ${r.url().replace(world.base, "")}`); });
  try { await play(walk, { browser, context }); } catch (error) { console.log(`::warning::${name} stopped: ${String(error).slice(0, 300)}`); }
  report[name] = { presses: walk.presses, steps: walk.steps, ...(errors.length && { errors }) };
  await writeFile(join(out, "people.json"), JSON.stringify(report, null, 1)); await context.close();
};
const together = queue.filter(([name]) => !late.has(name));
await Promise.all([0, 1, 2].map(async (lane) => { for (const [index, journey] of together.entries()) if (index % 3 === lane) await run(journey); }));
for (const journey of queue.filter(([name]) => late.has(name))) await run(journey);
await browser.close();
for (const [name, { presses, steps }] of Object.entries(report)) console.log(`${name}: ${steps.length} steps, ${presses} presses, ${steps.filter(({ failed }) => failed).length} failed`);
process.exit(0);
