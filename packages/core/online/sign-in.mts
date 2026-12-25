// Signing in as anybody does: our API's page, the code we'd have mailed (read from the test version's own database), the way back.
import { type Page } from "@playwright/test";
import { type World, assert, hide, hostsOf, look, note, pause } from "./base.mts";

/** Our own database package: `db.query` reads, `matching` turns the same filter into a write's, `make` writes one row. */
export async function database() {
  const it = await import("@zoonk/db");
  const make = async <Table extends keyof typeof it.tables>(table: Table, values: object): Promise<any> => it.foundRow(await it.db.insert(it.tables[table] as any).values(values as any).returning() as any);
  return { ...it, make };
}

export async function readCode(email: string): Promise<string> {
  const { symmetricDecrypt } = await import("../../auth/node_modules/better-auth/dist/crypto/index.mjs" as string);
  const { db } = await database();
  for (let n = 0; n < 40; n += 1) {
    const row = await db.query.verifications.findFirst({ orderBy: { createdAt: "desc" }, where: { identifier: `sign-in-otp-${email}` } });
    if (row) {
      const code: string = await symmetricDecrypt({ data: row.value.slice(0, row.value.lastIndexOf(":")), key: process.env.BETTER_AUTH_SECRET });
      assert.match(code, /^\d{6}$/u);
      hide(code);
      return code;
    }
    await pause(500);
  }
  throw new Error("No code was made for this address");
}

/** From our API's login page to wherever it sends them back. */
export async function signInOnScreen(world: World, page: Page, { email, name }: { email: string; name: string }, picture = "", goesTo: (url: URL) => boolean = (url) => url.origin === world.teams.base && !url.pathname.startsWith("/auth")) {
  await page.waitForURL((url) => hostsOf(world.api).includes(url.origin) && url.pathname.startsWith("/auth"));
  const box = page.getByRole("textbox", { name: "Email" });
  await box.waitFor();
  if (picture) await look(page, `${picture}-login`);
  await box.fill(email);
  await page.getByRole("button", { exact: true, name: "Continue" }).click();
  await page.waitForURL(/\/otp/u);
  if (picture) await look(page, `${picture}-code`);
  const code = await readCode(email);
  await page.getByRole("textbox").first().click();
  await page.keyboard.type(code, { delay: 40 });
  const asksName = page.getByRole("textbox", { exact: true, name: "Name" });
  const back = page.waitForURL(goesTo, { timeout: 40_000 }).then(() => "back");
  const setup = page.waitForURL((url) => hostsOf(world.api).includes(url.origin) && url.pathname.includes("/setup"), { timeout: 40_000 }).then(() => "setup");
  const first = await Promise.any([back, setup]);
  note("after the code:", first);
  if (first === "setup") {
    if (picture) await look(page, `${picture}-name`);
    await asksName.fill(name);
    await page.getByRole("button", { exact: true, name: "Continue" }).click();
    await back;
  }
  return first;
}
