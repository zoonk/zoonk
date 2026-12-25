import { globSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { LAPTOP, PHONE, type World, fact, look, note, step } from "./base.mts";
import { makeCompany, openMember, passNotice, writeCourse } from "./company.mts";
import { database, signInOnScreen } from "./sign-in.mts";

const ROOT = fileURLToPath(new URL("../../../apps/teams/src/app/", import.meta.url));

/** Every page of a company there is a file for. `id` stands for a course, a person, a document and the rest. */
export function companyPages(id: string): string[] {
  const files = globSync("[[]lang]/(app)/c/[[]company]/**/page.tsx", { cwd: ROOT });
  return files.map((file) => file.split("/c/[company]")[1]!.replace(/\/page\.tsx$/u, "").replaceAll(/\/\([a-z]+\)/gu, "").replace("[role]", "owns").replace("[place]", "1").replaceAll(/\[\w+\]/gu, id)).toSorted();
}

/** What each page's title says, five tabs at a time. */
export async function readPages(open: () => Promise<import("@playwright/test").Page>, address: string, paths: readonly string[], known: RegExp, also: (page: import("@playwright/test").Page, path: string, words: string) => Promise<string> = async () => "") {
  const queue = [...paths], said: Record<string, string[]> = {};
  await Promise.all(Array.from({ length: 5 }, async () => {
    const page = await open();
    for (let path = queue.shift(); path !== undefined; path = queue.shift()) {
      await page.goto(`/c/${address}${path}`).catch((error: unknown) => note("no page", path, String(error).split("\n")[0]));
      const title = page.getByRole("heading", { name: known }).first();
      const words = await title.waitFor({ timeout: 9000 }).then(() => title.innerText(), async () => `else “${(await page.getByRole("heading").allInnerTexts()).slice(0, 2).join(" / ")}”`);
      (said[words + (await also(page, path, words))] ??= []).push(path || "/");
    }
  }));
  for (const [words, all] of Object.entries(said)) note("PAGES", all.length, words, all.join(" "));
  return Object.entries(said).map(([words, all]) => `${all.length} “${words}”${words.startsWith("else") ? ` (${all.join(" ")})` : ""}`).join(", ");
}

/** Somebody's session ends elsewhere (signed out everywhere, a new proof of their email), with this browser still open. */
export async function rowended(world: World) {
  const { db, matching, tables } = await database();
  const company = await makeCompany();
  const { address } = company, owner = company.people.owner!;
  const trainingId = await writeCourse(company.organizationId);
  const phone = await openMember(world, company, "owner", PHONE), laptop = await openMember(world, company, "owner", LAPTOP);
  await passNotice(phone.page, address);
  await laptop.page.goto(`/c/${address}/people`);
  await laptop.page.getByRole("heading", { level: 1, name: "People" }).waitFor();
  await db.delete(tables.sessions).where(matching.sessions({ userId: owner.userId }));

  await step("ended", "A tab that was left open, after a press", async () => {
    const link = laptop.page.getByRole("link", { name: "Courses" }).first();
    if (await link.isVisible().catch(() => false)) await link.click().catch(() => null);
    await laptop.page.getByRole("heading", { name: /Log in to continue|Page not found/u }).first().waitFor();
    await look(laptop.page, "ended-laptop-open-tab");
    const words = await laptop.page.getByRole("heading", { level: 1 }).first().innerText();
    if (words !== "Log in to continue") throw new Error(`It says “${words}”`);
    return `“${words}”`;
  }, laptop.page);
  await step("ended", "Every page of the company", async () => {
    const paths = companyPages(trainingId);
    const { openPage } = await import("./base.mts");
    const said = await readPages(() => openPage(world, phone.context, "ended"), address, paths, /Log in to continue|Page not found/u, async (page, path, words) => {
      if (words !== "Log in to continue") return "";
      const href = await page.getByRole("link", { name: "Continue" }).getAttribute("href");
      return decodeURIComponent(href ?? "").endsWith(`/c/${address}${path}`) ? ", back to it" : `, back to ${href}`;
    });
    if (said !== `${paths.length} “Log in to continue, back to it”`) throw new Error(`${paths.length} pages: ${said}`);
    return `${paths.length} pages, ${said}`;
  });
  await step("ended", "Continue, a code from their email, and they're on the page they were on", async () => {
    await phone.page.goto(`/c/${address}/courses/${trainingId}`);
    await phone.page.getByRole("heading", { name: "Log in to continue" }).waitFor();
    await look(phone.page, "ended-phone");
    await phone.page.getByRole("link", { name: "Continue" }).click();
    await signInOnScreen(world, phone.page, { email: owner.email, name: "Paula Nunes" });
    await phone.page.getByRole("heading", { level: 1, name: "Safe lifting" }).waitFor();
    await look(phone.page, "ended-phone-back");
    return new URL(phone.page.url()).pathname.replace(address, "…").replace(trainingId, "…");
  }, phone.page);
}
