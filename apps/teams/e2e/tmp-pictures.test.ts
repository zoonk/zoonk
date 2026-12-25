import { expect, test } from "@zoonk/e2e/fixtures";
import { sofaArrivedTorn } from "../../../packages/core/src/practice/ready/sofa-arrived-torn";
import { prisma } from "../../../packages/db/src/index";
import { openShop } from "./_test-utils/shop";

/** The practice page as its owner sees it, with a situation of the company's, and the rows of what practice costs. */
for (const [size, viewport] of Object.entries({ laptop: { height: 900, width: 1440 }, phone: { height: 844, width: 390 } })) {
  test(`in the app ${size}`, async ({ baseURL, browser, context, page }) => {
    await page.setViewportSize(viewport);
    const { company } = await openShop({ baseURL, lead: context, worker: await browser.newContext() });
    const { id, organizationId } = await prisma.teamsPerson.findFirstOrThrow({ where: { company: { address: company }, name: { startsWith: "Lena" } } });
    await prisma.teamsPerson.update({ data: { role: "owns" }, where: { id } });
    await prisma.teamsSituation.create({ data: { channels: ["phone", "chat"], isOpen: true, language: "en", organizationId, page: { ...sofaArrivedTorn.page }, state: "ready", title: sofaArrivedTorn.page.title } as never });
    await page.goto(`/c/${company}/practice`);
    const seen = page.getByRole("button", { name: "Got it" });
    if (await seen.count()) await seen.click();
    for (const [name, path] of [["practice", `/c/${company}/practice`], ["settings", `/c/${company}/settings`], ["ai", `/c/${company}/settings/ai`]] as const) {
      await page.goto(path);
      await page.waitForLoadState("networkidle").catch(() => null);
      await page.screenshot({ fullPage: true, path: `test-results/pictures/${size}-owner-${name}.png` });
      console.log("SAYS", size, name, JSON.stringify((await page.locator("body").innerText()).split("\n").filter((line) => line.includes("$")).slice(0, 20)));
    }
    expect("pictures taken").toBe("so the artifact is kept");
  });
}
