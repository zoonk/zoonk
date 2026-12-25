import { randomUUID } from "node:crypto";
import { type Locator } from "@playwright/test";
import { type TutorToolOffer } from "@zoonk/core/lesson-questions/tutor-tool-offer-contract";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { expectHydrated, holdScripts } from "@zoonk/e2e/hydration";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { isJsonObject } from "@zoonk/utils/json";
import { expect, test } from "./fixtures";
import { asPersona } from "./learn-personas";
import { proposeMorePractice, stubBuddy, toProposal } from "./tutor-answer";

const REPRICED = "Your plan changed since you saw this. Here’s what it does now.";

function readChangeStatus(changeId: string) {
  return db.query.planChanges
    .findFirst({ where: { id: changeId } })
    .then(foundRow)
    .then((change) => change.status);
}

async function applyAndUndo(card: Locator, changeId: string) {
  // The fixture saves the change without its effect, as one from an earlier day: the first tap
  // works it out from today's path and asks again; the second applies it.
  await card.getByRole("button", { name: "Change my plan" }).click();

  await expect(card.getByText(REPRICED)).toBeVisible();
  await expect(card).toHaveAccessibleName("Longer practice after your lessons?");
  expect(await readChangeStatus(changeId)).toBe("proposed");

  await card.getByRole("button", { name: "Change my plan" }).click();

  await expect(card).toHaveAccessibleName("Longer practice after your lessons.");
  await expect.poll(() => readChangeStatus(changeId)).toBe("applied");

  await card.getByRole("button", { name: "Undo" }).click();

  await expect(card).toHaveAccessibleName("Longer practice after your lessons?");
  await expect(card.getByRole("button", { name: "Change my plan" })).toBeVisible();
  await expect.poll(() => readChangeStatus(changeId)).toBe("proposed");
}

const MS_PER_HOUR = 3_600_000;

/** A conversation as an earlier visit left it: one question, answered. */
async function conversationFixture({
  askedAt = new Date(),
  goalId,
  question,
  toolOffer,
  userId,
}: {
  askedAt?: Date;
  goalId: string;
  question: string;
  toolOffer?: TutorToolOffer;
  userId: string;
}) {
  const thread = foundRow(
    await db
      .insert(tables.lessonQuestionThreads)
      .values({ createdAt: askedAt, goalId, kind: "plan", updatedAt: askedAt, userId })
      .returning(),
  );

  await db
    .insert(tables.lessonQuestions)
    .values({
      answer: `Answer to: ${question}`,
      contextKind: "plan",
      contextSnapshot: {},
      createdAt: askedAt,
      goalId,
      question,
      requestFingerprint: randomUUID(),
      requestId: randomUUID(),
      status: "completed",
      threadId: thread.id,
      toolOffer,
    });

  return thread;
}

test.describe("Buddy tab", () => {
  test("deleting only the confirmed conversation opens a blank one that a question and its follow-up go to, and keeps its sibling", async ({
    browser,
  }) => {
    await asPersona(browser, { persona: "buddy" }, async ({ page, user }) => {
      const scope = { goalId: user.goalId, userId: user.id };

      await stubBuddy({
        answers: [{ answer: "Disorder grows." }, { answer: "Heat flows one way." }],
        page,
      });

      const [chat] = await Promise.all([
        conversationFixture({ ...scope, question: "Which topic was difficult?" }),
        conversationFixture({ ...scope, question: "What is superposition?" }),
      ]);

      const plan = foundRow(await db.query.plans.findFirst({ where: { goalId: user.goalId } }));
      const change = await proposeMorePractice(plan.id);

      await db
        .update(tables.lessonQuestions)
        .set({ planChangeId: change.id })
        .where(eq(tables.lessonQuestions.threadId, chat.id));

      await page.goto(`/buddy/${chat.id}`);
      const menu = page.getByRole("button", { exact: true, name: "Otto" });
      const remove = page.getByRole("menuitem", { name: "Delete conversation" });
      const composer = page.getByRole("textbox", { name: "Message Otto" });
      await expectHydrated(composer);
      await menu.click();

      await expect(remove).toBeVisible();

      await remove.click();
      const confirmation = page.getByRole("alertdialog");

      await expect(confirmation.getByRole("link", { name: "What Otto remembers" })).toHaveAttribute(
        "href",
        /settings\/about-you$/u,
      );

      await confirmation.getByRole("button", { name: "Cancel" }).click();

      await expect(page.getByText("Answer to: Which topic was difficult?")).toBeVisible();

      await menu.click();
      await remove.click();
      await confirmation.getByRole("button", { exact: true, name: "Delete" }).click();

      await expect(page).toHaveURL(/\/buddy\/new$/u);
      await expect(composer).toHaveValue("");
      await expect(page.getByText(/Which topic was difficult/u)).toHaveCount(0);

      await composer.fill("What is entropy?");
      await composer.press("Enter");

      await expect(page.getByText("Disorder grows.")).toBeVisible();

      await composer.fill("Why does it grow?");
      await composer.press("Enter");

      await expect(page.getByText("Heat flows one way.")).toBeVisible();

      await expect(
        page.getByRole("region", { name: "Conversation with Otto" }).getByText("What is entropy?"),
      ).toBeVisible();

      const threads = await db.query.lessonQuestionThreads.findMany({
        columns: {},
        where: { goalId: user.goalId, kind: "plan", userId: user.id },
        with: { questions: { columns: { question: true } } },
      });

      expect(
        threads.map(({ questions }) => questions.map(({ question }) => question).toSorted()),
      ).toContainEqual(["What is entropy?", "Why does it grow?"]);

      await page.reload();

      await expect(
        page.getByRole("region", { name: "Conversation with Otto" }).getByText("Why does it grow?"),
      ).toBeVisible();

      await expect(page.getByRole("link", { name: /What is superposition/u })).toBeVisible();
      await expect(page.getByText(/Which topic was difficult/u)).toHaveCount(0);

      await page.goto("/plan");
      const card = page.getByRole("region", { name: /practice/u });
      const failure = card.getByRole("alert");

      await page.route("**/plan", (route) =>
        route.request().postData()?.includes(change.id) ? route.abort() : route.fallback(),
      );

      await card.getByRole("button", { name: "Not now" }).click();

      await expect(failure).toBeVisible();

      await page.unroute("**/plan");
      await page.getByRole("link", { exact: true, name: "Today" }).first().click();

      await expect(page).toHaveURL(/\/today$/u);

      await page.goBack();

      await expect(card).toBeVisible();
      await expect(failure).toHaveCount(0);

      await applyAndUndo(card, change.id);
      await card.getByRole("button", { name: "Not now" }).click();

      await expect.poll(() => readChangeStatus(change.id)).toBe("declined");
    });
  });

  test("leaving Buddy while deleting ends the confirmation even when Back restores the same chat", async ({
    browser,
  }) => {
    await asPersona(browser, { persona: "buddy" }, async ({ page, user }) => {
      const chat = await conversationFixture({
        goalId: user.goalId,
        question: "Which words should I review?",
        userId: user.id,
      });

      const held = Promise.withResolvers<null>();
      const sent = Promise.withResolvers<null>();
      const path = `**/v1/goals/${user.goalId}/buddy/conversations/${chat.id}`;

      await page.route(path, async (route) => {
        if (route.request().method() !== "DELETE") {
          await route.continue();
          return;
        }

        sent.resolve(null);
        await held.promise;
        await route.fulfill({ status: 409 });
      });

      await page.goto(`/buddy/${chat.id}`);
      await expectHydrated(page.getByRole("textbox", { name: "Message Otto" }));
      await page.getByRole("link", { exact: true, name: "Plan" }).first().click();

      await expect(page).toHaveURL(/\/plan$/u);

      await page.goBack();
      const menu = page.getByRole("button", { exact: true, name: "Otto" });
      await menu.click();
      await page.getByRole("menuitem", { name: "Delete conversation" }).click();
      const dialog = page.getByRole("alertdialog");
      const confirm = dialog.getByRole("button", { exact: true, name: "Delete" });
      await confirm.click();
      await sent.promise;

      await expect(confirm).toHaveAttribute("aria-busy", "true");

      await page.goForward();

      await expect(page).toHaveURL(/\/plan$/u);

      await page.goBack();

      await expect(menu).toBeVisible();
      await expect(dialog).toHaveCount(0);

      await menu.click();
      await page.getByRole("menuitem", { name: "Delete conversation" }).click();
      const reply = page.waitForResponse(path);
      held.resolve(null);
      await reply;

      await expect(dialog.getByRole("alert")).toHaveCount(0);

      await confirm.click();

      await expect(dialog.getByRole("alert")).toHaveText(
        "Couldn’t delete the conversation. Try again.",
      );

      await dialog.getByRole("button", { name: "Cancel" }).click();

      await expect(page.getByText("Answer to: Which words should I review?")).toBeVisible();
    });
  });

  test("a focus choice still edits the offered plan after another device switches goals", async ({
    browser,
  }) => {
    await asPersona(browser, { persona: "exam" }, async ({ page, user }) => {
      const { goalId } = user;

      const thread = await conversationFixture({
        goalId,
        question: "Where should I focus?",
        toolOffer: { goalId, kind: "chooseFocus" },
        userId: user.id,
      });

      await page.goto(`/buddy/${thread.id}`);

      const open = page
        .getByRole("region", { name: "Choose where to focus" })
        .getByRole("link", { name: "Open" });

      await open.click();

      const sheet = page.getByRole("dialog", { name: "Where to focus" });

      await sheet.getByRole("button", { name: "Close" }).click();
      await page.goBack();
      await open.click();

      await expect(sheet).toBeVisible();

      const other = await goalFixture({ userId: user.id });

      await db
        .update(tables.userLearningProfiles)
        .set({ activeGoalId: other.id })
        .where(eq(tables.userLearningProfiles.userId, user.id));

      await page.reload();

      const plan = () =>
        db.query.plans.findFirst({ columns: { settings: true }, where: { goalId } }).then(foundRow);

      const before = await plan();

      await sheet.getByRole("checkbox", { checked: false }).last().click();
      await sheet.getByRole("button", { name: "Save" }).click();

      await expect(sheet.getByRole("button", { name: "Undo" })).toBeVisible();
      expect(await plan()).not.toStrictEqual(before);

      await expect(
        db.query.userLearningProfiles.findFirst({ where: { userId: user.id } }).then(foundRow),
      ).resolves.toMatchObject({ activeGoalId: other.id });
    });
  });

  test("a new day opens blank, and a first question makes a conversation of its own that the list opens beside the earlier one", async ({
    browser,
  }) => {
    await asPersona(browser, { persona: "buddy" }, async ({ page, user }) => {
      const earlier = await conversationFixture({
        askedAt: new Date(Date.now() - 2 * 24 * MS_PER_HOUR),
        goalId: user.goalId,
        question: "What is superposition?",
        userId: user.id,
      });

      await stubBuddy({ answers: [{ answer: "Light spreads like a wave." }], page });
      await page.goto("/today");
      await page.getByRole("link", { name: /^Otto/u }).first().click();

      const conversation = page.getByRole("region", { name: "Conversation with Otto" });
      const composer = conversation.getByRole("textbox", { name: "Message Otto" });
      const list = page.getByRole("complementary", { name: "Conversations" });

      await expectHydrated(composer);

      await expect(composer).toBeFocused();

      await expect(list.getByRole("link", { name: /^What is superposition\?/u })).toBeVisible();
      await expect(conversation.getByText("What is superposition?")).toBeHidden();

      await expect(list.getByRole("link", { name: "New conversation" })).toHaveAttribute(
        "aria-current",
        "page",
      );

      await composer.fill("Why is light a wave?");
      await composer.press("Enter");

      await expect(conversation.getByText("Light spreads like a wave.")).toBeVisible();

      // The address names the conversation without loading the page again: the composer keeps focus.
      await expect(page).toHaveURL(/\/buddy\/[0-9a-f-]{36}$/u);
      await expect(composer).toBeFocused();

      const created = foundRow(new URL(page.url()).pathname.split("/").at(-1));

      await expect(list.getByRole("link", { name: /^Why is light a wave\?/u })).toHaveAttribute(
        "aria-current",
        "page",
      );

      await expect
        .poll(() =>
          db.$count(
            tables.lessonQuestionThreads,
            matching.lessonQuestionThreads({
              goalId: user.goalId,
              id: created,
              kind: "plan",
              userId: user.id,
            }),
          ),
        )
        .toBe(1);

      await list.getByRole("link", { name: /^What is superposition\?/u }).click();

      await expect(page).toHaveURL(new RegExp(`/buddy/${earlier.id}$`, "u"));
      await expect(conversation.getByText("Answer to: What is superposition?")).toBeVisible();
      await expect(conversation.getByText("Why is light a wave?")).toBeHidden();

      await list.getByRole("link", { name: "New conversation" }).click();

      await expect(page).toHaveURL(/\/buddy\/new$/u);
      await expect(conversation.getByText("Answer to: What is superposition?")).toBeHidden();
      await expect(conversation.getByRole("article")).toHaveCount(0);
      await expect(composer).toHaveValue("");

      // A visit later the same day comes back to today's conversation.
      await page.goto("/buddy");

      await expect(conversation.getByText("Light spreads like a wave.")).toBeVisible();
      await expect(conversation.getByText("What is superposition?")).toBeHidden();
    });
  });

  test("a question still on its way when the learner leaves for Today and comes back leaves the next new conversation blank", async ({
    browser,
  }) => {
    await asPersona(browser, { persona: "buddy" }, async ({ page, user }) => {
      await stubBuddy({
        answers: [{ answer: "Light spreads like a wave." }, { answer: "Through measurement." }],
        page,
      });

      const { promise: sent, resolve: arrived } = Promise.withResolvers<null>();
      const { promise: saved, resolve: save } = Promise.withResolvers<null>();
      const { promise: replied, resolve: reply } = Promise.withResolvers<null>();
      let holdNext = true;

      await page.route("**/v1/goals/*/buddy/conversations/*/questions", async (route) => {
        if (route.request().method() !== "POST" || !holdNext) {
          await route.continue();
          return;
        }

        holdNext = false;
        arrived(null);
        await saved;
        const response = await route.fetch();
        await replied;
        await route.fulfill({ response });
      });

      const countConversations = () =>
        db.$count(
          tables.lessonQuestionThreads,
          matching.lessonQuestionThreads({ goalId: user.goalId, kind: "plan", userId: user.id }),
        );

      await page.goto("/buddy/new");

      const conversation = page.getByRole("region", { name: "Conversation with Otto" });
      const composer = conversation.getByRole("textbox", { name: "Message Otto" });
      const tabs = page.getByRole("navigation", { name: "Learning tabs" });
      const list = page.getByRole("complementary", { name: "Conversations" });

      await expectHydrated(composer);
      await composer.fill("Why is light a wave?");
      await composer.press("Enter");
      await sent;

      await tabs.getByRole("link", { exact: true, name: "Today" }).click();

      await expect(page).toHaveURL(/\/today$/u);

      save(null);

      await expect.poll(countConversations).toBe(1);

      await tabs.getByRole("link", { name: /Otto/u }).click();

      await expect(page).toHaveURL(/\/buddy$/u);
      await expect(conversation.getByText("Why is light a wave?")).toBeVisible();

      await list.getByRole("link", { name: "New conversation" }).click();

      await expect(page).toHaveURL(/\/buddy\/new$/u);
      await expect(conversation.getByRole("article")).toHaveCount(0);

      reply(null);

      await expect(list.getByRole("link", { name: /^Why is light a wave\?/u })).toBeVisible();
      await expect(page).toHaveURL(/\/buddy\/new$/u);
      await expect(conversation.getByText("Why is light a wave?")).toBeHidden();
      await expect(conversation.getByRole("article")).toHaveCount(0);

      await composer.fill("How do you read one?");
      await composer.press("Enter");

      await expect(conversation.getByText("Through measurement.")).toBeVisible();
      await expect.poll(countConversations).toBe(2);

      await list.getByRole("link", { name: /^Why is light a wave\?/u }).click();

      await expect(conversation.getByText("Light spreads like a wave.")).toBeVisible();
    });
  });

  test("a question from search that saves after the learner left isn't offered again on Back", async ({
    browser,
  }) => {
    await asPersona(browser, { persona: "buddy" }, async ({ page, user }) => {
      await stubBuddy({ answers: [{ answer: "Air scatters blue light most." }], page });

      const { promise: held, resolve: release } = Promise.withResolvers<null>();
      const { promise: sent, resolve: arrived } = Promise.withResolvers<null>();
      let holdNext = true;

      await page.route("**/v1/goals/*/buddy/conversations/*/questions", async (route) => {
        if (route.request().method() === "POST" && holdNext) {
          holdNext = false;
          arrived(null);
          await held;
        }

        await route.continue();
      });

      const countConversations = () =>
        db.$count(
          tables.lessonQuestionThreads,
          matching.lessonQuestionThreads({ goalId: user.goalId, kind: "plan", userId: user.id }),
        );

      await page.goto("/buddy/new?ask=Why%20is%20the%20sky%20blue%3F");

      const conversation = page.getByRole("region", { name: "Conversation with Otto" });
      const composer = conversation.getByRole("textbox", { name: "Message Otto" });
      const tabs = page.getByRole("navigation", { name: "Learning tabs" });

      await expectHydrated(composer);

      await expect(composer).toHaveValue("Why is the sky blue?");

      await composer.press("Enter");
      await sent;

      await tabs.getByRole("link", { exact: true, name: "Today" }).click();

      await expect(page).toHaveURL(/\/today$/u);

      release(null);

      await expect.poll(countConversations).toBe(1);

      await page.goBack();

      await expect(page).toHaveURL(/\/buddy\/new$/u);
      await expect(page.getByRole("link", { name: /Why is the sky blue\?/u })).toBeVisible();
      await expect(conversation.getByRole("article")).toHaveCount(0);
      await expect(composer).toHaveValue("");
      expect(await countConversations()).toBe(1);
    });
  });

  test("a question from search waits in a new conversation's composer, and a conversation of another learner or another goal doesn't open", async ({
    browser,
  }) => {
    await asPersona(browser, { persona: "buddy" }, async ({ page, user }) => {
      const stranger = await userFixture();
      const strangerGoal = await goalFixture({ userId: stranger.id });

      const otherGoal = await goalFixture({ userId: user.id });

      const [, elsewhere, theirs] = await Promise.all([
        conversationFixture({
          goalId: user.goalId,
          question: "What should I review today?",
          userId: user.id,
        }),
        conversationFixture({
          goalId: otherGoal.id,
          question: "A question about my other goal",
          userId: user.id,
        }),
        conversationFixture({
          goalId: strangerGoal.id,
          question: "A stranger's own question",
          userId: stranger.id,
        }),
      ]);

      const countAsked = () =>
        db.$count(
          tables.lessonQuestions,
          matching.lessonQuestions({ thread: { userId: user.id } }),
        );

      const asked = await countAsked();

      await page.goto("/buddy/new?ask=Why%20is%20the%20sky%20blue%3F");

      const conversation = page.getByRole("region", { name: "Conversation with Otto" });
      const composer = conversation.getByRole("textbox", { name: "Message Otto" });

      await expect(composer).toHaveValue("Why is the sky blue?");
      await expect(conversation.getByRole("article")).toHaveCount(0);
      expect(await countAsked()).toBe(asked);

      // Their own conversation of a goal they aren't on gives way to this goal's own.
      await page.goto(`/buddy/${elsewhere.id}`);

      await expect(page).toHaveURL(/\/buddy$/u);
      await expect(conversation.getByText("Answer to: What should I review today?")).toBeVisible();
      await expect(page.getByText("A question about my other goal")).toBeHidden();

      const release = await holdScripts(page);
      await page.goto(`/buddy/${theirs.id}`, { waitUntil: "domcontentloaded" });

      await expect(page.getByText("This page isn’t here")).toBeVisible();
      await expect(page.getByText("A stranger's own question")).toHaveCount(0);

      await page.getByRole("button", { name: "Search for buddy" }).click();
      await release();

      await expect(page.getByRole("dialog", { name: "Search or ask" })).toBeVisible();
      await expect(page.getByText("A stranger's own question")).toHaveCount(0);
    });
  });

  test("the buddy proposes a plan change that applies only on the learner's tap, and Undo takes it back", async ({
    browser,
  }) => {
    await asPersona(browser, { persona: "buddy" }, async ({ page, user }) => {
      const plan = foundRow(await db.query.plans.findFirst({ where: { goalId: user.goalId } }));
      const change = await proposeMorePractice(plan.id);
      const question = "Longer practice after your lessons?";

      const asked = await stubBuddy({
        answers: [
          {
            answer: "Done: I prepared it. Tap Change my plan for more practice.",
            planChange: toProposal(change),
          },
        ],
        page,
      });

      await page.goto("/buddy");

      const conversation = page.getByRole("region", { name: "Conversation with Otto" });
      const composer = conversation.getByRole("textbox", { name: "Message Otto" });

      await composer.fill("I want more practice");

      await expect(conversation.getByRole("button", { name: "Send" })).toBeEnabled();

      await composer.press("Enter");

      // The card's title is the question while proposed and the statement once applied.
      const card = conversation.getByRole("region", { name: /practice/u });

      await expect(card).toHaveAccessibleName(question);
      await expect(card.getByRole("button", { name: "Change my plan" })).toBeVisible();
      expect(asked).toStrictEqual([{ question: "I want more practice" }]);
      expect(await readChangeStatus(change.id)).toBe("proposed");

      await applyAndUndo(card, change.id);
    });
  });

  test("Not now pressed before the page hydrates declines the change once it does", async ({
    browser,
  }) => {
    await asPersona(browser, { persona: "buddy" }, async ({ page, user }) => {
      const plan = foundRow(await db.query.plans.findFirst({ where: { goalId: user.goalId } }));
      const change = await proposeMorePractice(plan.id);

      const thread = foundRow(
        await db
          .insert(tables.lessonQuestionThreads)
          .values({ goalId: user.goalId, kind: "plan", userId: user.id })
          .returning(),
      );

      await db
        .insert(tables.lessonQuestions)
        .values({
          answer: "Tap Change my plan for more practice.",
          contextKind: "plan",
          contextSnapshot: {},
          goalId: user.goalId,
          planChangeId: change.id,
          question: "I want more practice",
          requestFingerprint: randomUUID(),
          requestId: randomUUID(),
          status: "completed",
          threadId: thread.id,
        });

      const release = await holdScripts(page);
      await page.goto("/buddy", { waitUntil: "domcontentloaded" });

      const card = page.getByRole("region", { name: "Longer practice after your lessons?" });
      await card.getByRole("button", { name: "Not now" }).click();
      await release();

      await expect(card.getByRole("status")).toHaveText("Your plan stays as it was.");
      await expect.poll(() => readChangeStatus(change.id)).toBe("declined");
    });
  });

  test("the buddy offers another content country, which saves and owes the plan's rebuild only on the learner's tap", async ({
    browser,
  }) => {
    // The persona's goal is in Portuguese, which names its countries; the app speaks English.
    await asPersona(browser, { persona: "buddy" }, async ({ page, user }) => {
      const goal = foundRow(await db.query.goals.findFirst({ where: { id: user.goalId } }));
      const details = isJsonObject(goal.details) ? goal.details : {};

      await db
        .update(tables.goals)
        .set({ contentCountry: "PT", details: { ...details, countryDependent: true } })
        .where(eq(tables.goals.id, goal.id));

      const readCountry = async () => {
        const saved = foundRow(await db.query.goals.findFirst({ where: { id: goal.id } }));
        return saved.contentCountry;
      };

      const readRebuilds = () =>
        db.$count(
          tables.followUps,
          matching.followUps({ key: goal.id, kind: "rebuildGoalCurriculum" }),
        );

      await stubBuddy({
        answers: [
          {
            answer: "Tap Change country and I'll make your plan for Germany.",
            toolOffer: {
              country: "DE",
              countryName: "Alemanha",
              goalId: goal.id,
              kind: "contentCountry",
              languageFlag: "de",
            },
          },
        ],
        page,
      });

      await page.goto("/buddy");

      const conversation = page.getByRole("region", { name: /^Conversation with /u });
      await conversation.getByRole("textbox", { name: /^Message /u }).fill("I moved to Germany.");

      await expect(conversation.getByRole("button", { name: "Send" })).toBeEnabled();

      await conversation.getByRole("textbox", { name: /^Message /u }).press("Enter");

      const germany = conversation.getByRole("region", { name: "Country: Alemanha" });
      const status = germany.getByRole("status");

      await expect(germany.getByRole("button", { name: "Change country" })).toBeVisible();
      await expect(status).toBeEmpty();
      expect(await readCountry()).toBe("PT");
      expect(await readRebuilds()).toBe(0);

      await germany.getByRole("button", { name: "Change country" }).click();

      await expect(status).toHaveText(
        "Saved. Your new plan is getting ready, and you can keep studying.",
      );

      await expect.poll(readCountry).toBe("DE");
      await expect.poll(readRebuilds).toBe(1);
    });
  });
});
