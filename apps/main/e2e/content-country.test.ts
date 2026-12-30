import { randomUUID } from "node:crypto";
import { getDailySpendBudgetMicros } from "@zoonk/core/entitlements/limits";
import { type Filter, db, eq, foundRow, matching, tables } from "@zoonk/db";
import { centerOf, expectHydrated, holdScripts } from "@zoonk/e2e/hydration";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { usageRecordsFixture } from "@zoonk/testing/fixtures/usage";
import { isJsonObject } from "@zoonk/utils/json";
import { expect, test } from "./fixtures";
import { asPersona } from "./learn-personas";

test.describe("Content country", () => {
  test("asks which country a country-dependent goal is about, and saves the pick only on Continue", async ({
    noProgressUser,
    userWithoutProgress: page,
  }) => {
    const goal = await goalFixture({
      details: { answered: ["buddy"], countryDependent: true, subject: "personal finance" },
      prompt: `organize my finances ${randomUUID()}`,
      title: "Organize my finances",
      userId: noProgressUser.id,
    });

    await page.goto(`/start/${goal.id}`);

    await expect(
      page.getByRole("heading", { name: "Which country should your lessons be about?" }),
    ).toBeVisible();

    const continueButton = page.getByRole("button", { name: "Continue" });

    await expect(continueButton).toBeDisabled();

    const another = page.getByRole("button", { name: "Another country" });
    await another.click();

    const picker = page.getByRole("dialog", { name: "Country" });
    await picker.getByRole("combobox", { name: "Search countries" }).fill("port");
    await picker.getByRole("option", { name: "Portugal" }).click();

    await expect(picker).toBeHidden();

    const portugal = page.getByRole("radio", { name: "Portugal" });

    await expect(portugal).toBeChecked();
    await expect(portugal).toBeFocused();

    const readGoal = () => db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow);

    await expect
      .poll(async () => {
        const unsaved = await readGoal();
        return unsaved.contentCountry;
      })
      .toBeNull();

    await continueButton.click();

    await expect(
      page.getByRole("heading", { name: "How much do you already know?" }),
    ).toBeVisible();

    // The next question shows while the pick saves.
    await expect
      .poll(async () => {
        const goalNow = await readGoal();
        return goalNow.contentCountry;
      })
      .toBe("PT");

    const saved = await readGoal();

    const answered = isJsonObject(saved.details) ? saved.details.answered : null;

    expect(answered).toContain("contentCountry");

    const profile = await db.query.userLearningProfiles.findFirst({
      where: { userId: noProgressUser.id },
    });

    expect(profile?.homeCountry ?? null).toBeNull();
  });

  test("a press begun on a scrolled question while its code arrives still opens the full list", async ({
    noProgressUser,
    userWithoutProgress: page,
  }) => {
    const goal = await goalFixture({
      details: { answered: ["buddy"], countryDependent: true },
      planRevealedAt: null,
      userId: noProgressUser.id,
    });

    // Short enough that the question scrolls.
    await page.setViewportSize({ height: 420, width: 1280 });
    const release = await holdScripts(page);
    await page.goto(`/start/${goal.id}`, { waitUntil: "domcontentloaded" });

    const another = page.getByRole("button", { name: "Another country" });
    await another.scrollIntoViewIfNeeded();
    await page.mouse.wheel(0, 600);

    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);

    const { x, y } = await centerOf(another);
    await page.mouse.move(x, y);
    await page.mouse.down();
    await release();
    await expectHydrated(another);
    await page.mouse.up();

    await expect(page.getByRole("dialog", { name: "Country" })).toBeVisible();
  });

  for (const kind of ["learn", "exam"] as const) {
    test(`Back restores a country from the full list and accepts a correction for ${kind}`, async ({
      noProgressUser,
      userWithoutProgress: page,
    }) => {
      const goal = await goalFixture({
        details: { answered: ["buddy"], countryDependent: true },
        kind,
        planRevealedAt: null,
        userId: noProgressUser.id,
      });

      await page.goto(`/start/${goal.id}`);
      const back = page.getByRole("button", { name: "Back to Country" });

      const pick = async (name: string) => {
        await page.getByRole("button", { name: "Another country" }).click();
        const picker = page.getByRole("dialog", { name: "Country" });
        await picker.getByRole("combobox", { name: "Search countries" }).fill(name);
        await picker.getByRole("option", { name }).first().click();
        await page.getByRole("button", { exact: true, name: "Continue" }).click();
        await back.click();

        await expect(page.getByRole("radio", { name })).toBeChecked();
      };

      await pick("Portugal");
      await pick("Canada");

      await expect
        .poll(() => db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow))
        .toMatchObject({ contentCountry: "CA" });
    });
  }

  test("an exam's country keeps its required frame when Back returns to it", async ({
    noProgressUser,
    userWithoutProgress: page,
  }) => {
    const goal = await goalFixture({
      details: { answered: ["buddy"], countryDependent: true },
      kind: "exam",
      planRevealedAt: null,
      userId: noProgressUser.id,
    });

    await page.goto(`/start/${goal.id}`);
    const more = page.getByRole("button", { name: "More" });

    await expect(page.getByRole("button", { name: "Another country" })).toBeVisible();
    await expect(more).toHaveCount(0);

    await page.getByRole("button", { name: "Another country" }).click();
    const picker = page.getByRole("dialog", { name: "Country" });
    await picker.getByRole("combobox", { name: "Search countries" }).fill("Portugal");
    await picker.getByRole("option", { name: "Portugal" }).first().click();
    await page.getByRole("button", { exact: true, name: "Continue" }).click();

    await expect(more).toBeVisible();

    await page.getByRole("button", { name: "Back to Country" }).click();

    await expect(page.getByRole("radio", { name: "Portugal" })).toBeChecked();
    await expect(more).toHaveCount(0);
    await expect(page.getByRole("button", { exact: true, name: "Skip" })).toHaveCount(0);
  });

  test("changes a started goal's country from the Plan after asking, and keeps the plan while the new one is prepared", async ({
    browser,
  }) => {
    // The persona's goal is in Portuguese, which names its countries; the app speaks English.
    await asPersona(browser, { persona: "buddy" }, async ({ page, user }) => {
      const goal = foundRow(await db.query.goals.findFirst({ where: { id: user.goalId } }));
      const details = isJsonObject(goal.details) ? goal.details : {};
      const answered = Array.isArray(details.answered) ? details.answered : [];

      await db
        .update(tables.goals)
        .set({
          contentCountry: "PT",
          details: {
            ...details,
            answered: [...answered, "contentCountry"],
            countryDependent: true,
          },
        })
        .where(eq(tables.goals.id, goal.id));

      const readCountry = async () => {
        const saved = foundRow(await db.query.goals.findFirst({ where: { id: goal.id } }));
        return saved.contentCountry;
      };

      await page.goto("/plan");
      await page.getByRole("button", { name: "Adjust plan" }).click();
      const editor = page.getByRole("dialog", { name: "Adjust plan" });

      await editor.getByRole("button", { name: "Portugal" }).click();

      const picker = page.getByRole("dialog", { name: "Country" });
      const search = picker.getByRole("combobox", { name: "Search countries" });
      await search.fill("alem");
      await picker.getByRole("option", { name: "Alemanha" }).click();

      const confirm = page.getByRole("alertdialog", { name: "Change country?" });

      await expect(confirm).toContainText("New country: Alemanha.");

      await confirm.getByRole("button", { name: "Cancel" }).click();

      await expect(confirm).toBeHidden();
      await expect(picker).toBeVisible();
      expect(await readCountry()).toBe("PT");

      await picker.getByRole("option", { name: "Alemanha" }).click();
      await confirm.getByRole("button", { name: "Change country" }).click();

      await expect(picker).toBeHidden();
      await expect.poll(readCountry).toBe("DE");

      await expect(editor.getByRole("button", { name: "Alemanha" })).toBeVisible();

      await page.keyboard.press("Escape");

      await expect(page.getByText("Getting your new plan ready")).toBeVisible();
      await expect(page.locator('[data-slot="stages"]')).toBeVisible();

      const where = {
        key: goal.id,
        kind: "rebuildGoalCurriculum",
        userId: goal.userId,
      } satisfies Filter<"followUps">;

      // The workflow admits the rebuild before a graph can save. Wait for that write before
      // substituting for the model, so admission can't overwrite the simulated save.
      await expect
        .poll(async () => {
          const rebuild = await db.query.followUps.findFirst({ columns: { input: true }, where });
          return rebuild?.input;
        })
        .toMatchObject({ admitted: true });

      await db
        .update(tables.followUps)
        .set({ input: { goalId: goal.id, graphSaved: true } })
        .where(matching.followUps(where));

      await expect(page.getByText("Your new plan is ready.")).toBeVisible({ timeout: 15_000 });
      await expect(page.getByText("Getting your new plan ready")).toBeHidden();
    });
  });

  for (const screen of [
    { name: "Learn", path: "/learn" },
    { name: "All stages", path: "/plan" },
  ]) {
    test(`${screen.name} can retry again when a rebuild fails before its first refresh`, async ({
      browser,
    }) => {
      await asPersona(browser, { persona: "buddy" }, async ({ page, user }) => {
        await db
          .update(tables.goals)
          .set({ subjectIsDiscipline: true })
          .where(eq(tables.goals.id, user.goalId));

        const rebuild = foundRow(
          await db
            .insert(tables.followUps)
            .values({
              failedAt: new Date(),
              input: { audience: "practitioner", goalId: user.goalId },
              key: user.goalId,
              kind: "rebuildGoalCurriculum",
              userId: user.id,
            })
            .returning(),
        );

        await usageRecordsFixture({
          costMicros: getDailySpendBudgetMicros("free"),
          count: 1,
          kind: "upload",
          userId: user.id,
        });

        // Deliver the retry's response after admission has failed, so the first refresh cannot see preparing.
        let revision = rebuild.revision;

        await page.route(
          (url) => url.pathname.endsWith(screen.path),
          async (route) => {
            if (route.request().method() !== "POST") {
              await route.continue();
              return;
            }

            const response = await route.fetch();
            revision += 1;

            await expect
              .poll(() => db.query.followUps.findFirst({ where: { id: rebuild.id } }))
              .toMatchObject({ failedAt: expect.any(Date), revision });

            await route.fulfill({ response });
          },
        );

        await page.goto(screen.path);
        const retry = page.getByRole("button", { name: "Try again" });

        const retryAndWait = async (expectedRevision: number) => {
          const finished = page.waitForResponse(
            (response) =>
              response.request().method() === "POST" &&
              new URL(response.url()).pathname.endsWith(screen.path),
          );

          await retry.click();
          await finished;

          expect(revision).toBe(expectedRevision);
          await expect(retry).toBeEnabled();
        };

        await retryAndWait(rebuild.revision + 1);
        await retryAndWait(rebuild.revision + 2);
      });
    });
  }
});
