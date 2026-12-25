import { type Page } from "@playwright/test";
import { type World, look } from "./base.mts";
import { makeCompany, openMember } from "./company.mts";
import { database } from "./sign-in.mts";

type Company = Awaited<ReturnType<typeof makeCompany>>;

/** The company has the sofa conversation, and somebody starts it from its own page. */
export async function startReady(_world: World, { address, organizationId }: Company, page: Page, way: "chat" | "phone"): Promise<string> {
  const { sofaArrivedTorn } = await import("../src/practice/ready/sofa-arrived-torn");
  const { make } = await database();
  const situation = await make("teamsSituations", { channels: ["phone", "chat"], isOpen: true, language: "en", page: sofaArrivedTorn.page, readyId: sofaArrivedTorn.id, state: "ready", organizationId, title: sofaArrivedTorn.page.title });
  await page.goto(`/c/${address}/practice`);
  await look(page, "4-practice");
  await page.goto(`/c/${address}/practice/${situation.id}`);
  const seen = page.getByRole("button", { name: "Got it" });
  await seen.or(page.getByRole("button", { name: /^Start (?:call|chat)|^By chat/u })).first().waitFor();
  if (await seen.count()) await seen.click();
  await page.getByRole("button", { name: /^Start (?:call|chat)|^By chat/u }).first().waitFor();
  await look(page, "4-pick");
  await page.getByRole("button", { name: way === "chat" ? /^(?:Start chat|By chat|Chat)/u : "Start call" }).first().click();
  await page.waitForURL(/practice\/run\//u, { timeout: 30_000 });
  return /run\/([\da-f-]{36})/u.exec(page.url())![1]!;
}
export { openMember };
