import { execFileSync } from "node:child_process";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { SESSION_HINT, SESSION_HINT_COOKIE } from "@zoonk/auth/session-hint";
import { shoot } from "./shoot";
import { siteAccount } from "./site-account";
import { test } from "./test";

test.describe.configure({ retries: 0, timeout: 300_000 });
/** The same words whichever way the app reads the database. */
const sql = (text: string) => execFileSync("psql", [process.env.DATABASE_URL ?? "", "-v", "ON_ERROR_STOP=1", "-Atqc", text], { encoding: "utf8" }).trim();

test("pictures of a company's dashboard", async ({ browser, contextOptions }) => {
  const [account, company] = await Promise.all([siteAccount(), brandSiteFixture({ name: "Cedar School" })]);
  const org = company.organization.id, { course, lessons } = company.answer;
  const plan = sql(`INSERT INTO subscriptions (id, plan, reference_id, status, period_start, period_end, provider) VALUES (uuidv7(), 'company', '${org}', 'active', date_trunc('month', now()), date_trunc('month', now()) + interval '1 month', 'stripe') RETURNING id`);
  const month = (start: string, end: string, closed: string) => sql(`INSERT INTO brand_periods (organization_id, subscription_id, starts_at, ends_at, closed_at) VALUES ('${org}', '${plan}', ${start}, ${end}, ${closed}) RETURNING id`);
  const last = month("date_trunc('month', now()) - interval '1 month'", "date_trunc('month', now())", "date_trunc('month', now())"), now = month("date_trunc('month', now())", "date_trunc('month', now()) + interval '1 month'", "NULL");
  const charge = (period: string, kind: string, micros: number, key: string) => sql(`INSERT INTO brand_charges (organization_id, period_id, kind, amount_micros, occurred_at, source_key) SELECT '${org}', id, '${kind}', ${micros}, starts_at + interval '2 days', '${key}' FROM brand_periods WHERE id = '${period}'`);
  for (const [period, name] of [[last, "a"], [now, "b"]] as const) { charge(period, "ai", 4_310_000, `${name}-1`); charge(period, "ai", 1_275_500, `${name}-2`); charge(period, "lesson", 100_000, `${name}-3`); charge(period, "lesson", 100_000, `${name}-4`); sql(`UPDATE brand_periods SET settled_micros = 5785500 WHERE id = '${period}'`); }
  sql(`INSERT INTO members (organization_id, role, user_id) VALUES ('${org}', 'owner', '${account.userId}')`);
  const document = sql(`INSERT INTO brand_documents (organization_id, origin, state, title, url, created_at, read_at) VALUES ('${org}', 'site', 'ready', 'Help center', 'https://help.cedar.example', now() - interval '3 days', now() - interval '3 days') RETURNING id`);
  sql(`INSERT INTO brand_documents (organization_id, origin, state, title, url, created_at, unread_pages, pages_found, problem) VALUES ('${org}', 'upload', 'failed', 'Price list 2026.pdf', 'https://files.cedar.example/prices.pdf', now() - interval '2 days', '{2,5}', 9, 'pagesUnread'), ('${org}', 'upload', 'owed', 'Returns policy.pdf', 'https://files.cedar.example/returns.pdf', now() - interval '1 day', '{}', NULL, NULL)`);
  const url = `https://${company.organization.slug}.zoonk.app`;
  const cookies = [...account.cookies.split("; ").filter((entry) => !entry.startsWith(`${SESSION_HINT_COOKIE}=`)).map((entry) => { const at = entry.indexOf("="); return { domain: new URL(url).hostname, expires: -1, httpOnly: true, name: entry.slice(0, at), path: "/", sameSite: "Lax" as const, secure: true, value: entry.slice(at + 1) }; }), { domain: new URL(url).hostname, expires: -1, httpOnly: false, name: SESSION_HINT_COOKIE, path: "/", sameSite: "Lax" as const, secure: true, value: SESSION_HINT }];
  const options = { ...contextOptions, storageState: { cookies, origins: [] } };
  for (const [name, path] of [["home", ""], ["billing", "/settings/billing"], ["sources", "/sources"], ["source", `/sources/${document}`], ["courses", "/courses"], ["course", `/courses/${course.id}`], ["lesson", `/courses/${course.id}/${lessons[0]?.lesson.id}`]] as const) {
    await shoot({ browser, name, open: async (page) => (await page.goto(`${url}/dashboard${path}`))?.status(), options });
  }
});
