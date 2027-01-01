import { type Page } from "@playwright/test";
import { db, tables } from "@zoonk/db";
import { createAccount } from "./site-account";
import { type VisitSite } from "./test";

/** Opens a page of a company's dashboard as someone who owns the company, and says where its site is. */
export async function openDashboard({
  host,
  organizationId,
  page,
  path,
  visitSite,
}: {
  host: string;
  organizationId: string;
  page: Page;
  path: string;
  visitSite: VisitSite;
}): Promise<string> {
  const { cookies, userId } = await createAccount();
  await db.insert(tables.members).values({ organizationId, role: "owner", userId });
  const origin = await visitSite({ cookie: cookies, host });
  await page.goto(`${origin}/dashboard/${path}`);
  return origin;
}
