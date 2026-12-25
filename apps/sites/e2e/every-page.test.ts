import { listGoalIds, listTaughtIds, personaAccount } from "./persona-account";
import { fillRoute, siteRoutes } from "./site-routes";
import { expect, test } from "./test";

for (const { persona, state } of [
  { persona: "exam", state: "mock-ready" },
  { persona: "language", state: "call-result" },
] as const) {
  test(`draws every page of a company's ${persona} goal`, async ({ context, visitSite }) => {
    // Every page of the app, each in its own tab: a page that sends people on never cuts the next one short.
    test.slow();

    const { cookies, goalId, subdomain } = await personaAccount({ onSite: true, persona, state });
    const [made, taught] = await Promise.all([listGoalIds(goalId), listTaughtIds(goalId)]);
    const origin = await visitSite({ cookie: cookies, host: subdomain });

    const ids = Object.fromEntries(
      Object.entries({ ...taught, ...made }).map(([name, [first]]) => [name, first]),
    );

    const failures: string[] = [];

    for (const route of siteRoutes) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- One page after another.
      const page = await context.newPage();
      page.on("pageerror", (error) => failures.push(`${route} ${error.message}`));

      // oxlint-disable-next-line eslint/no-await-in-loop -- As above.
      await page.goto(`${origin}/${fillRoute(route, ids)}`);

      // oxlint-disable-next-line eslint/no-await-in-loop -- As above.
      if (await page.getByText("This page didn’t load").count()) {
        failures.push(`${route} drew its error`);
      }

      // oxlint-disable-next-line eslint/no-await-in-loop -- As above.
      await page.close();
    }

    expect(failures).toStrictEqual([]);
  });
}
