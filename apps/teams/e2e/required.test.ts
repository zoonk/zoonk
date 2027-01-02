import { type Request } from "@playwright/test";
import { expect, test } from "@zoonk/e2e/fixtures";
import { centerOf } from "@zoonk/e2e/hydration";
import { uniqueTag } from "@zoonk/e2e/unique-tag";
import { db, foundRow, tables } from "../../../packages/db/src/index";
import { courseFixture } from "../../../packages/testing/src/fixtures/courses";
import { openOwnCompany } from "./_test-utils/own-company";

/** What was wrong in each record of a person, and whether it's the one that counts. */
function listWhatCounts(spreadsheet: string, name: string): (string | undefined)[][] {
  const [head = [], ...rows] = spreadsheet
    .trim()
    .split("\r\n")
    .map((line) => line.slice(1, -1).split('","'));

  const read = (row: readonly string[], column: string) => row[head.indexOf(column)];

  return rows
    .filter((row) => read(row, "name")?.startsWith(name))
    .map((row) => [read(row, "corrected"), read(row, "counts")])
    .toSorted((a, b) => a.join(",").localeCompare(b.join(",")));
}

test("a company sets up what a law asks, corrects a record and hands an inspector one link", async ({
  baseURL,
  browser,
  context,
  page,
}) => {
  const address = await openOwnCompany({ baseURL, context });
  const required = `/c/${address}/required`;

  await page.goto(`${required}/law/us-forklifts`);
  await page.getByRole("button", { name: "Record a class" }).click();
  await page.getByLabel("Taught at").fill("Syracuse warehouse");
  await page.getByLabel("Taught by").fill("Raymond Cole");
  await page.getByRole("button", { name: "Add people" }).click();
  await page.getByRole("dialog").getByRole("checkbox", { name: "Carla Mendes" }).click();

  // The list stays for the rest of the class.
  await expect(
    page.getByRole("dialog").getByRole("checkbox", { name: "Maya Torres" }),
  ).toBeVisible();

  await page.getByRole("dialog").getByRole("button", { name: "Done" }).click();
  await page.getByRole("button", { name: "Record 1 person" }).click();

  // Nobody was asked to take it, so there's only who has a record.
  await expect(page.getByText("1 of 1 person")).toBeVisible();

  await page.goto(`${required}/past`);

  await page.getByRole("button", { name: "Paste a list, or drop a file" }).click();

  await page
    .getByRole("textbox", { name: "Paste your list" })
    .fill("Maya Torres, Forklifts, 2025-11-04");

  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Add 1 record" }).click();

  await page.getByRole("link", { name: /^Forklifts/u }).click();

  await expect(page.getByText("2 of 2 people")).toBeVisible();

  await page.goto(`${required}/past`);
  await page.getByRole("link", { name: "Pasted list" }).click();

  await expect(page.getByRole("button", { name: "Take this list back" })).toBeVisible();

  await page.goto(`${required}/inspector`);

  await page.getByRole("link", { name: /^Forklifts/u }).click();

  await expect(page.getByRole("row", { name: /Maya Torres/u })).toBeVisible();

  await page.getByRole("button", { name: "Correct Carla Mendes’s record" }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("Name").fill("Carla M. Mendes");
  await sheet.getByLabel("What was wrong?").fill("Her whole name");
  await sheet.getByRole("button", { name: "Correct it" }).click();

  await expect(page.getByText("Corrected: Her whole name")).toBeVisible();

  await page.getByRole("button", { name: "Correct Carla M. Mendes’s record" }).click();
  await sheet.getByLabel("Taught by").fill("Raymond J. Cole");
  await sheet.getByLabel("What was wrong?").fill("His initial");
  await sheet.getByRole("button", { name: "Correct it" }).click();

  await expect(page.getByText("Corrected: His initial")).toBeVisible();

  // The one that was wrong stays, and only what took its place counts.
  const spreadsheet = await page.request.get(`/api/data/${address}/proof`);

  expect(listWhatCounts(await spreadsheet.text(), "Carla")).toStrictEqual([
    ["", "no"],
    ["Her whole name", "no"],
    ["His initial", "yes"],
  ]);

  await page.getByRole("button", { name: "Share for 7 days" }).click();
  const link = await page.getByText(/\/inspect\//u).innerText();
  const path = new URL(link).pathname;

  const outside = await browser.newContext();
  const inspector = await outside.newPage();
  await inspector.goto(path);

  await expect(inspector.getByText("Carla M. Mendes")).toHaveCount(0);

  await inspector.getByLabel("Your name").fill("Ines Duarte");
  await inspector.getByRole("button", { name: "See the records" }).click();

  await expect(inspector.getByRole("row", { name: /Carla M. Mendes/u })).toBeVisible();
  await expect(inspector.getByRole("button", { name: /^Correct/u })).toHaveCount(0);

  await page.reload();

  await page.getByRole("button", { name: "Share" }).click();

  await expect(page.getByText(/Opened by Ines Duarte/u)).toBeVisible();

  await page.getByRole("button", { name: "Stop it: Forklifts" }).click();

  await expect(page.getByText("Ended")).toBeVisible();

  await inspector.reload();

  await expect(inspector.getByText("Carla M. Mendes")).toHaveCount(0);
});

/** Each training with the record of one person. Without a law, it's only kept by its own name. */
async function keepRecords(
  address: string,
  records: readonly { cardId: string | null; personName: string; title: string }[],
): Promise<void> {
  const { organizationId } = foundRow(
    await db.query.teamsCompanies.findFirst({ where: { address } }),
  );

  await Promise.all(
    records.map(async ({ cardId, personName, title }) => {
      const person = foundRow(
        await db.query.teamsPeople.findFirst({ where: { name: personName, organizationId } }),
      );

      const training =
        cardId &&
        (await db
          .insert(tables.teamsTrainings)
          .values({ cardId, organizationId, state: "ready", title })
          .returning()
          .then(foundRow));

      await db
        .insert(tables.teamsProofs)
        .values({
          code: uniqueTag(),
          doneOn: new Date("2026-06-14"),
          organizationId,
          personId: person.id,
          personName,
          source: cardId ? "inPerson" : "beforeZoonk",
          title,
          trainingId: training ? training.id : null,
        });
    }),
  );
}

test("what a company prints for one training has nobody else's records", async ({
  baseURL,
  context,
  page,
}) => {
  const address = await openOwnCompany({ baseURL, context });

  await keepRecords(address, [
    { cardId: "us-forklifts", personName: "Maya Torres", title: "Forklifts" },
    { cardId: "us-ai-at-work", personName: "Carla Mendes", title: "AI at work" },
  ]);

  const answer = Promise.withResolvers<null>();

  await page.route(/\/inspector\/training\//u, async (route) => {
    await answer.promise;
    await route.continue();
  });

  await page.goto(`/c/${address}/required/inspector`);

  // Everything is what was open first, and never what the next address shows.
  await expect(page.getByRole("link", { name: /^AI at work/u })).toBeVisible();

  const print = page.getByRole("link", { name: "Print or save" });

  const { x, y } = await centerOf(print);
  await page.getByLabel("Which training").selectOption({ label: "Forklifts" });

  // Until its records are there, a press would print the ones before, so it does nothing.
  await page.mouse.click(x, y);
  answer.resolve(null);

  await expect(page.getByRole("heading", { name: "Forklifts" })).toBeVisible();

  await print.click();

  await expect(page.getByRole("heading", { name: `${address}, training records` })).toBeVisible();

  const papers = page.getByRole("heading", { level: 2 });

  await expect(papers).toHaveText(["Forklifts"]);
  await expect(page.getByRole("row", { name: /Maya Torres/u })).toBeVisible();

  await page.getByRole("switch", { name: "Add signatures, tests and every lesson" }).click();

  await expect(page.getByText(/^Each line says what was kept/u)).toBeVisible();
  await expect(papers).toHaveText(["Forklifts"]);
});

/** What a link on screen loads of its page before anybody presses it. */
function isPrefetch(request: Request): boolean {
  return request.headers()["next-router-prefetch"] === "2";
}

test("whoever presses at once prints the training they opened, and not everybody's records", async ({
  baseURL,
  context,
  page,
}) => {
  const address = await openOwnCompany({ baseURL, context });
  const drill = "Fire/smoke drill, 100%";
  const file = `/c/${address}/proof`;

  await keepRecords(address, [
    { cardId: null, personName: "Maya Torres", title: "First aid" },
    { cardId: null, personName: "Carla Mendes", title: drill },
  ]);

  const printed = Promise.withResolvers<null>();

  // The press comes before the browser has the drill's own file.
  await page.route(
    (url) => url.pathname === `${file}/named/${encodeURIComponent(drill)}`,
    async (route) => {
      if (isPrefetch(route.request())) {
        await printed.promise;
      }

      await route.continue();
    },
  );

  const isLoaded = (path: string) =>
    page.waitForEvent(
      "requestfinished",
      (request) => new URL(request.url()).pathname === path && isPrefetch(request),
    );

  const firstAid = isLoaded(`${file}/named/First%20aid`);
  await page.goto(`/c/${address}/required/inspector/named/First%20aid`);
  await firstAid;

  const everything = isLoaded(file);
  await page.getByLabel("Which training").selectOption({ label: "Everything required" });
  await everything;

  await page.getByRole("link", { name: drill }).click();

  await expect(page.getByRole("heading", { name: drill })).toBeVisible();

  await page.getByRole("link", { name: "Print or save" }).click();

  // The page before has the same heading, so only the file's own title says it opened.
  await expect(page.getByRole("heading", { name: `${address}, training records` })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2 })).toHaveText([drill]);

  printed.resolve(null);
});

/** Zoonk's own course on it, with every lesson written. */
async function writeOurCourse(cardId: string): Promise<void> {
  const { id: organizationId } = foundRow(
    await db.query.organizations.findFirst({ where: { slug: "teams-zoonk" } }),
  );

  const [training] = await db
    .insert(tables.teamsTrainings)
    .values({ cardId, organizationId, state: "ready", title: cardId })
    .onConflictDoNothing()
    .returning();

  if (training) {
    const { id: courseId } = await courseFixture({ organizationId, visibility: "private" });

    await db
      .insert(tables.teamsEditions)
      .values({
        courseId,
        language: "en",
        organizationId,
        readyAt: new Date(),
        trainingId: training.id,
      });
  }
}

test("a law's course asks who gets it first, and then what it needs from the company", async ({
  baseURL,
  context,
  page,
}) => {
  await writeOurCourse("us-ai-at-work");
  const address = await openOwnCompany({ baseURL, context });

  await page.goto(`/c/${address}/required/law/us-ai-at-work`);
  await page.getByRole("button", { name: "Give it to…" }).click();

  const sheet = page.getByRole("dialog");

  // Only whoever uses AI at work takes it, so nobody is picked for them.
  await sheet.getByText("Everyone").click();
  await page.getByRole("button", { name: "Next, 3 questions" }).click();

  await expect(sheet.getByRole("heading", { name: "Who answers questions" })).toBeVisible();

  await sheet.getByRole("button", { name: "Carla Mendes" }).click();

  await expect(sheet.getByRole("heading", { name: "Somebody else to ask" })).toBeVisible();
  await expect(sheet.getByRole("button", { name: "Maya Torres" })).toBeVisible();
  await expect(sheet.getByRole("button", { name: "Carla Mendes" })).toBeHidden();

  await sheet.getByRole("button", { name: "Maya Torres" }).click();

  // Nothing it has to write stands in the way: this can come when it has it.
  await expect(sheet.getByRole("textbox", { name: "The AI tools" })).toBeVisible();

  await sheet.getByRole("button", { name: "Later" }).click();
  await sheet.getByRole("button", { exact: true, name: "More" }).click();
  await sheet.getByRole("button", { name: "Get a link for your group chat" }).click();

  // The page behind it has no button to give it anymore, and the link is still there to copy.
  await expect(page.getByText("0 of 2 people")).toBeVisible();
  await expect(sheet.getByText(/\/j\//u)).toBeVisible();
});

test("whoever left to pay for a law's course comes back to the same people on its own page", async ({
  baseURL,
  context,
  page,
}) => {
  await writeOurCourse("us-ai-at-work");
  const address = await openOwnCompany({ baseURL, context });

  const { organizationId } = foundRow(
    await db.query.teamsCompanies.findFirst({ where: { address } }),
  );

  const [training, carla] = await Promise.all([
    db
      .insert(tables.teamsTrainings)
      .values({ cardId: "us-ai-at-work", organizationId, title: "AI at work" })
      .returning()
      .then(foundRow),
    db.query.teamsPeople
      .findFirst({ where: { name: "Carla Mendes", organizationId } })
      .then(foundRow),
  ]);

  // Where the payment page sends them, as the sheet they left asked it to.
  await page.goto(`/c/${address}/courses/${training.id}?give=1&to=${carla.id}&paid=1`);

  await expect(page).toHaveURL(new RegExp(`/required/${training.id}$`, "u"));

  const sheet = page.getByRole("dialog");

  await expect(sheet.getByText("Carla Mendes")).toBeVisible();
  await expect(sheet.getByRole("button", { name: "Next, 3 questions" })).toBeEnabled();
});

test("a company finds the laws of its place by what its people do, and says later which dates are its own", async ({
  baseURL,
  context,
  page,
}) => {
  const address = await openOwnCompany({ baseURL, context });
  const shops = "Violence in shops, New York";

  await page.goto(`/c/${address}/required/laws`);

  await expect(page.getByRole("heading", { name: "What does the law ask of you?" })).toBeVisible();

  await expect(page.getByRole("link", { name: shops })).toBeHidden();

  await page.getByRole("button", { name: "Shops" }).click();
  await page.getByRole("link", { name: shops }).click();
  await page.getByRole("button", { name: "All it asks" }).click();
  await page.getByText("In the law’s own words").click();

  await expect(page.getByRole("blockquote").first()).toBeVisible();

  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Give it to…" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "I don’t know yet" }).click();

  // The giving they pressed for goes on, and it can wait.
  await expect(page.getByRole("dialog").getByRole("button", { name: /^Next/u })).toBeVisible();

  await page.keyboard.press("Escape");

  // Until somebody says which one is theirs, the page asks it and gives no date.
  const larger = page.getByRole("button", { name: "50 or more people in shops" });
  await larger.click();

  await expect(page.getByRole("heading", { name: "Which is yours?" })).toHaveCount(0);

  await page.reload();

  await expect(page.getByRole("heading", { level: 1, name: shops })).toBeVisible();
  await expect(larger).toHaveCount(0);
});
