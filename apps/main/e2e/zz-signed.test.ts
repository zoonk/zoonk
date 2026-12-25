import { createE2EPersona } from "@zoonk/e2e/fixtures/personas";
import { getBaseURL } from "@zoonk/e2e/fixtures/base-url";
import { test } from "@playwright/test";
import { shoot } from "./shoot";

test.describe.configure({ mode: "parallel", retries: 0, timeout: 240_000 });
const PAGES = [["exam", "today", "/today"], ["exam", "plan", "/plan"], ["exam", "exam", "/exam"], ["exam", "lessons", "/lessons"], ["language", "today-language", "/today"], ["stocks", "certificates", "/certificates"], ["stocks", "stats", "/stats"], ["exam", "settings", "/settings"], ["exam", "brands", "/brands"], ["exam", "reminders", "/settings/reminders"], ["language", "subscription", "/subscription"], ["stocks", "start", "/start"]] as const;
for (const persona of ["exam", "language", "stocks"] as const) {
  test(`pictures of ${persona}`, async ({ browser }) => {
    const { storageState } = await createE2EPersona(getBaseURL(), { persona });
    for (const [whose, name, path] of PAGES) {
      if (whose === persona) await shoot({ browser, name, open: async (page) => (await page.goto(getBaseURL() + path))?.status(), options: { storageState } });
    }
  });
}
