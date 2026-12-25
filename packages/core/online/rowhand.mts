// A real Chrome with a window that does one thing at a time, told from this Mac, and sends back a locked picture after each.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { type Page } from "@playwright/test";
import { LAPTOP, OUT, PHONE, type World, clean, note, openPerson, pause, pub } from "./base.mts";
import { readCode } from "./sign-in.mts";

type Told = { at?: [number, number]; do: string; name?: string; nth?: number; role?: string; text?: string; who?: string; words?: string };
const REPO = "https://github.com/zoonk/zoonk", BRANCH = process.env.GITHUB_REF_NAME!;
const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });

export async function rowhand(world: World) {
  const dir = join(process.env.RUNNER_TEMP!, "hand"); mkdirSync(dir, { recursive: true });
  const { DefaultArtifactClient } = await import(join(process.env.RUNNER_TEMP!, "art/node_modules/@actions/artifact/lib/artifact.js")) as any;
  const store = new DefaultArtifactClient();
  const people: Record<string, Page> = {};
  const open = async (who: string) => (people[who] ??= (await openPerson(world, who, who.endsWith("phone") ? PHONE : LAPTOP)).page);
  /** What Vercel and the page are still doing: how long until nothing on the screen moves for 700 ms. */
  const settle = async (page: Page) => {
    const from = Date.now(); let last = "", since = Date.now(), first = 0;
    while (Date.now() - from < 20_000 && Date.now() - since < 700) {
      const now = await page.evaluate(() => `${location.href}|${document.body?.innerText ?? ""}|${document.querySelectorAll("[aria-busy=true],[data-slot=skeleton]").length}`).catch(() => String(Math.random()));
      if (now !== last) { last = now; since = Date.now(); first ||= Date.now() - from; }
      await pause(50);
    }
    return Math.max(0, since - from);
  };
  const act = async (told: Told) => {
    const page = await open(told.who ?? "owner");
    const find = () => {
      if (told.role) return page.getByRole(told.role as "button", told.name ? { name: told.name } : {}).nth(told.nth ?? 0);
      return page.getByText(told.text!, { exact: false }).nth(told.nth ?? 0);
    };
    const press = async () => (told.at ? page.mouse.click(...told.at) : find().click({ timeout: 8000 }));
    if (told.do === "goto") await page.goto(told.words!, { timeout: 60_000 });
    else if (told.do === "press") await press();
    else if (told.do === "type") { if (told.at || told.role || told.text) await press(); await page.keyboard.type(told.words!, { delay: 45 }); }
    else if (told.do === "key") await page.keyboard.press(told.words!);
    else if (told.do === "clear") { await press(); await page.keyboard.press("ControlOrMeta+A"); await page.keyboard.press("Backspace"); }
    else if (told.do === "scroll") await page.mouse.wheel(0, Number(told.words));
    else if (told.do === "back") await page.goBack();
    else if (told.do === "reload") await page.reload();
    // The one help: the mail with the code, which nobody can receive here.
    else if (told.do === "code") { const code = await readCode(told.words!); await page.keyboard.type(code, { delay: 60 }); }
    else if (told.do === "wait") await pause(Number(told.words));
    return page;
  };
  pub("hand", "ready");
  let done = 0; const until = Date.now() + 100 * 60_000; let idle = Date.now();
  while (Date.now() < until && Date.now() - idle < 25 * 60_000) {
    let all: Told[][] = [];
    try { git("fetch", "-q", "--depth", "1", REPO, BRANCH); all = JSON.parse(git("show", "FETCH_HEAD:hand.json")); } catch { /* Nothing told yet. */ }
    if (all.length <= done) { await pause(1500); continue; }
    const turn = all[done]!, id = String((done += 1)).padStart(3, "0"); idle = Date.now();
    if (turn[0]?.do === "end") break;
    const said: string[] = []; const pictures: string[] = [];
    let page: Page | undefined;
    for (const [n, told] of turn.entries()) {
      const from = Date.now();
      try { page = await act(told); const still = await settle(page); said.push(`${JSON.stringify(told)} -> still after ${still} ms (${Date.now() - from} in all)`); }
      catch (error) { said.push(`${JSON.stringify(told)} -> FAILED ${String(error).split("\n")[0]}`); page = people[told.who ?? "owner"]; break; }
      if (page && (n === turn.length - 1 || (told as any).look)) { const file = join(dir, `${id}-${n}.png`); await page.screenshot({ path: file, timeout: 15_000 }).catch(() => null); if (existsSync(file)) pictures.push(file); }
    }
    if (page) { if (!pictures.length) { const file = join(dir, `${id}-x.png`); await page.screenshot({ path: file, timeout: 15_000 }).catch(() => null); if (existsSync(file)) pictures.push(file); } said.push(`AT ${page.url()}`, `TITLE ${await page.title().catch(() => "")}`, "", (await page.locator("body").ariaSnapshot().catch(() => "")).slice(0, 9000)); }
    const words = join(dir, `${id}.txt`); writeFileSync(words, clean(said.join("\n")));
    note("HAND", id, ...said.slice(0, turn.length));
    const names = [words, ...pictures].map((file) => file.slice(dir.length + 1)), tar = join(dir, `${id}.tgz`), locked = join(dir, `${id}.cms`);
    execFileSync("tar", ["-czf", tar, "-C", dir, ...names]);
    execFileSync("openssl", ["cms", "-encrypt", "-binary", "-aes-256-cbc", "-outform", "DER", "-in", tar, "-out", locked, new URL("./online.crt", import.meta.url).pathname]);
    await store.uploadArtifact(`hand-${id}`, [locked], dir, { retentionDays: 1 });
    execFileSync("cp", ["-r", ...names.map((name) => join(dir, name)), OUT]);
    pub("hand", "ok", done);
  }
  void readFileSync;
}
