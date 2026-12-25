import { isGeminiLiveAvailable } from "@zoonk/ai/tasks/live-calls/gemini-live/gemini-live-session";
import { isGptLiveAvailable } from "@zoonk/ai/tasks/live-calls/gpt-live/gpt-live-session";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { languageGoalFixture } from "@zoonk/testing/fixtures/language";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { countDatabaseStatements } from "@zoonk/testing/statement-counter";
import { describe, expect, it, vi } from "vitest";
import { mockSession } from "../../_test-utils/mock-session";
import { getLanguageProgressView } from "../../view-models/language/get-language-progress-view";
import { getSpeakingPaper } from "./get-speaking-paper";

describe("the speaking paper read", () => {
  it("requires a session and hides another learner's goal", async () => {
    mockSession(null);

    await expect(getSpeakingPaper()).resolves.toStrictEqual({ status: "unauthorized" });

    const [{ goal }, other] = await Promise.all([languageGoalFixture(), userFixture()]);
    mockSession(other.id);

    await expect(getSpeakingPaper({ goalId: goal.id })).resolves.toStrictEqual({
      status: "notFound",
    });
  });

  it.each([false, true])("matches Progress's full task field with Plus: %s", async (plus) => {
    const { goal, user } = await languageGoalFixture();

    await db
      .update(tables.goals)
      .set({
        details: { reason: "Quero fazer o DELE um dia", targetLevel: "B2" },
        targetLanguage: "es",
      })
      .where(eq(tables.goals.id, goal.id));

    if (plus) {
      await db
        .insert(tables.subscriptions)
        .values({ plan: "plus", provider: "zoonk", referenceId: user.id, status: "active" });
    }

    mockSession(user.id);

    const full = await getLanguageProgressView({ goalId: goal.id });
    const narrow = await countDatabaseStatements(() => getSpeakingPaper({ goalId: goal.id }));

    if (full.status !== "ready") {
      throw new Error(`Expected Progress, got ${full.status}`);
    }

    expect(narrow.result).toStrictEqual({
      goalId: goal.id,
      paper: full.progress.speaking,
      status: "ready",
    });

    expect(narrow.result).toMatchObject({
      paper: { access: plus ? "open" : "plusRequired", exam: "dele", level: "B2" },
    });

    expect(narrow.writes).toBe(0);
  });

  it.each([false, true])("keeps past tries when calls are available: %s", async (available) => {
    const { goal, user } = await languageGoalFixture();

    await Promise.all([
      db
        .update(tables.goals)
        .set({
          details: { reason: "Quero fazer o DELE um dia", targetLevel: "B2" },
          targetLanguage: "es",
        })
        .where(eq(tables.goals.id, goal.id)),
      db
        .insert(tables.subscriptions)
        .values({ plan: "plus", provider: "zoonk", referenceId: user.id, status: "active" }),
    ]);

    const conversation = foundRow(
      await db
        .insert(tables.languageConversations)
        .values({
          endedAt: new Date("2026-10-01T12:00:00Z"),
          feedback: {
            brief: false,
            criteria: [{ bandHigh: 3, bandLow: 3, criterion: "coherence", evidence: "", tip: "" }],
            focus: "coherence",
            heard: true,
            kind: "examSpeaking",
          },
          goalId: goal.id,
          kind: "examSpeaking",
          language: "en",
          level: "B2",
          minutes: 5,
          scenario: {
            examTask: {
              card: {
                instructions: [],
                photos: [],
                prompts: [],
                summary: "",
                table: null,
                text: null,
              },
              exam: "dele",
              level: "B2",
              task: "t3",
            },
          },
          status: "completed",
          targetLanguage: "es",
          titleSnapshot: "DELE B2 task 3",
          userId: user.id,
        })
        .returning(),
    );

    mockSession(user.id);
    vi.mocked(isGeminiLiveAvailable).mockReturnValue(available);
    vi.mocked(isGptLiveAvailable).mockReturnValue(available);

    const full = await getLanguageProgressView({ goalId: goal.id });
    const narrow = await getSpeakingPaper({ goalId: goal.id });

    if (full.status !== "ready" || narrow.status !== "ready") {
      throw new Error("Expected both speaking reads to be ready");
    }

    expect(narrow.paper).toStrictEqual(full.progress.speaking);
    expect(narrow.paper?.access).toBe(available ? "open" : "callsPaused");

    expect(narrow.paper?.tasks.find((task) => task.key === "t3")?.lastTry).toMatchObject({
      conversationId: conversation.id,
      rated: 1,
    });
  });
});
