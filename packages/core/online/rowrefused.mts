import { type Locator, type Page } from "@playwright/test";
import { LAPTOP, type World, fact, headersFor, look, note, pause, readLogs, save, step } from "./base.mts";
import { makeCompany, openMember, writeCourse } from "./company.mts";
import { database } from "./sign-in.mts";

/** Made up, and in no other row: where one of these is in a log, a refused query put it there. */
const NAME = "Zulmira Quental", EMAIL = "zulmira.quental@finch.example", WORDS = "my left knee hurts since the fall";
const PRIVATE = /zulmira|quental|left knee/giu;
/** PostgreSQL keeps no such character, so whatever query carries it is refused. */
const NUL = "\u0000";

/** Somebody's words in queries the database refuses, by every kind of way in, and then what the logs kept of them. */
export async function rowrefused(world: World) {
  const from = Date.now();
  const { db, foundRow } = await database();
  const company = await makeCompany();
  const { address, organizationId } = company, owner = company.people.owner!;
  const trainingId = await writeCourse(organizationId);
  const { page } = await openMember(world, company, "owner", LAPTOP);
  const cookie = owner.cookies.map(({ name, value }) => `${name}=${value}`).join("; ");
  const ask = async (base: string, path: string, init: RequestInit = {}) => {
    const response = await fetch(base + path, { redirect: "manual", ...init, headers: { ...headersFor(world, base), cookie, ...(init.headers as Record<string, string>) } });
    const words = await response.text();
    if (PRIVATE.test(words.replaceAll(/<script.*?<\/script>/gsu, "")) && response.status >= 500) note("ANSWER REPEATS IT", path.split("?")[0], words.slice(0, 300));
    PRIVATE.lastIndex = 0;
    return response.status;
  };
  const post = (base: string, path: string, body: unknown, headers: Record<string, string> = {}) => ask(base, path, { body: JSON.stringify(body), headers: { "content-type": "application/json", origin: base, "sec-fetch-site": "same-origin", ...headers }, method: "POST" });
  const teams = world.teams.base, api = world.api.base;
  await step("refused", "Pages, asked with words the database refuses", async () => {
    const bad = encodeURIComponent(`${NAME}${NUL} ${WORDS}`), said: string[] = [];
    for (const path of [`/c/${address}/people?search=${bad}`, `/c/${address}/courses/library?search=${bad}`, `/c/${address}/courses/library?q=${bad}`, `/c/${bad}/people`, `/j/${bad}`, `/i/${bad}`, `/certificate/${bad}`]) said.push(`${path.split("?")[0]!.replace(address, "…").replace(bad, "…")} ${await ask(teams, path)}`);
    return said.join(", ");
  });
  await step("refused", "Our routes and API, sent words the database refuses", async () => {
    const said: string[] = [];
    for (const path of ["answers", "finishes", "opens", "places", "saves", "help"]) if (path !== "help") said.push(`${path} ${await post(teams, `/api/lesson/${path}`, { company: `${NAME}${NUL} ${WORDS}`, input: {} })}`);
    said.push(`practice line ${await post(teams, "/api/practice/line", { company: `${NAME}${NUL} ${WORDS}`, input: {}, runId: trainingId })}`);
    said.push(`login ${await post(api, "/v1/auth/email-otp/send-verification-otp", { email: `zulmira${NUL}quental@finch.example`, type: "sign-in" })}`);
    said.push(`login, wrong code ${await post(api, "/v1/auth/sign-in/email-otp", { email: EMAIL, name: `${NAME}${NUL}`, otp: `12${NUL}456` })}`);
    said.push(`profile ${await post(teams, "/api/auth/update-user", { name: `${NAME}${NUL}` })}`);
    return said.join(", ");
  });
  // Typed as React hears it. A browser keeps the character in what's pasted.
  const put = (page: Page, box: Locator, words: string) => box.evaluate((one, typed) => { const kind = one instanceof HTMLTextAreaElement ? HTMLTextAreaElement : HTMLInputElement; Object.getOwnPropertyDescriptor(kind.prototype, "value")!.set!.call(one, typed); one.dispatchEvent(new Event("input", { bubbles: true })); }, words);
  const addList = async (name: string, give: () => Promise<void>, wanted: RegExp) => {
    await page.goto(`/c/${address}/people/add`);
    // A file given before the page listens is given to nobody, and no person is that fast.
    await page.waitForTimeout(3000);
    await give();
    await page.waitForURL(/\/people\/add\/[\da-f-]{36}/u, { timeout: 15_000 }).catch(() => { throw new Error("It never opened the list"); });
    await page.getByText(wanted).first().waitFor();
    await look(page, `refused-list-${name}`);
    await page.getByRole("button", { name: /^(?:Add|Update) /u }).last().click();
    await page.waitForTimeout(4000);
    const kept = (await db.query.teamsPeople.findMany({ columns: { name: true }, where: { organizationId } })).map((one) => one.name).filter((one) => wanted.test(one));
    if (!kept.length || kept.some((one) => one.includes(NUL))) throw new Error(`Kept as ${JSON.stringify(kept)}`);
    return `kept as ${JSON.stringify(kept)}`;
  };
  await step("refused", "A pasted list with the character in a name gets in without it", () => addList("pasted", async () => {
    await put(page, page.getByRole("textbox", { name: "Or paste their names" }), `${NAME}${NUL}, ${EMAIL}`);
    await page.getByRole("button", { name: "Continue" }).click();
  }, /^Zulmira Quental$/u), page);
  await step("refused", "A list as Excel's Unicode Text writes it, with Polish, Turkish and Japanese names", () => addList("excel", async () => {
    const rows = ["Name\tEmail", "Łucja Żółć\tlucja@finch.example", "Ayşe Yıldız\tayse@finch.example", "田中 陽子\tyoko@finch.example"];
    await page.locator("input[type=file]").first().setInputFiles({ buffer: Buffer.from(`\uFEFF${rows.join("\r\n")}\r\n`, "utf16le"), mimeType: "text/plain", name: "people.txt" });
  }, /^(?:Łucja Żółć|Ayşe Yıldız|田中 陽子)$/u), page);
  await step("refused", "The company's own name, and somebody's who joins by a link", async () => {
    await page.goto(`/c/${address}/settings/company`);
    await page.getByRole("main").getByRole("button", { name: /^Finch/u }).click();
    const dialog = page.getByRole("dialog");
    await put(page, dialog.getByRole("textbox").first(), `Finch${NUL} Quental`);
    await dialog.getByRole("button", { name: "Save" }).click();
    await page.waitForTimeout(3000);
    const { name } = foundRow(await db.query.organizations.findFirst({ where: { id: organizationId } }));
    await page.goto(`/c/${address}/people/link`);
    await page.getByRole("button", { name: "Make the link" }).click();
    const link = /https?:\/\/\S+/u.exec(await page.getByText(/\/j\//u).first().innerText())![0];
    const other = await openMember(world, await makeCompany({ pays: false }), "owner");
    await other.page.goto(new URL(link).pathname);
    await put(other.page, other.page.getByRole("textbox").first(), `${NAME}${NUL} Two`);
    await other.page.getByRole("button", { name: "Ask to join" }).click();
    await other.page.waitForURL(/\/waiting/u, { timeout: 15_000 }).catch(() => null);
    await look(other.page, "refused-joining");
    const joined = (await db.query.teamsPeople.findMany({ columns: { name: true }, where: { organizationId } })).map((one) => one.name).find((one) => one.endsWith("Two"));
    if (name !== "Finch Quental" || joined !== `${NAME} Two`) throw new Error(`The company is ${JSON.stringify(name)}, whoever joined ${JSON.stringify(joined)}`);
    return `“${name}” and “${joined}”`;
  }, page);
  // Half an emoji: nothing drops it, and PostgreSQL keeps none inside JSON. So a query is still refused, with somebody's words beside it.
  const HALF = "\uD83D";
  await step("refused", "A company's name the database still refuses, so its log can be read", async () => {
    await page.goto(`/c/${address}/settings/company`);
    await page.getByRole("main").getByRole("button", { name: /^Finch/u }).click();
    const dialog = page.getByRole("dialog");
    // A list is repaired by the browser on its way. A name goes as JSON, and into the history as JSON.
    await put(page, dialog.getByRole("textbox").first(), `${NAME}${HALF} ${WORDS}`);
    await dialog.getByRole("button", { name: "Save" }).click();
    await page.waitForTimeout(5000);
    await look(page, "refused-half-emoji");
    const { name } = foundRow(await db.query.organizations.findFirst({ where: { id: organizationId } }));
    return name.startsWith(NAME) ? "it got in, so nothing was refused" : "refused, and the name stays as it was";
  }, page);
  await pause(45_000);
  await step("refused", "What both logs kept", async () => {
    const said: string[] = [], kept: string[] = []; let all = 0;
    for (const target of [world.teams, world.api]) {
      const rows = await readLogs(target, from);
      const lines = rows.flatMap((row) => (row.logs ?? []).map((line: any) => ({ level: line.level, path: String(row.requestPath).split("?")[0], status: row.statusCode, words: String(line.message) })));
      save(`refused-${target.app}.json`, JSON.stringify(lines, null, 1));
      const refused = lines.filter(({ words }) => /failed query|22021|22P05|invalid byte|unsupported Unicode|DrizzleQueryError/iu.test(words));
      const leaks = lines.filter(({ words }) => { PRIVATE.lastIndex = 0; return PRIVATE.test(words); });
      for (const line of refused) note("REFUSED", target.app, line.status, line.path, line.words.slice(0, 700));
      for (const line of leaks) note("LEAK", target.app, line.status, line.path, line.words.slice(0, 1500));
      said.push(`${target.app}: ${rows.length} requests, ${lines.length} lines, ${refused.length} of a refused query, ${leaks.length} with their words`);
      kept.push(...leaks.map(({ path }) => path)); all += refused.length;
    }
    if (!all) throw new Error(`No query was refused, so this proves nothing: ${said.join("; ")}`);
    if (kept.length) throw new Error(`${said.join("; ")}: ${[...new Set(kept)].join(" ")}`);
    return said.join("; ");
  });
  fact("refused", "NOTE\tthe address a person asks for is kept by Vercel's own request list, whatever we do");
}
