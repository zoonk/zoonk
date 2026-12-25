import { translateExamWords } from "@zoonk/ai/tasks/research/translate-exam-words";
import { listOwedExamWords } from "@zoonk/core/library/exams/words/ensure-exam-words";
import { loadLearnerBlueprint } from "@zoonk/core/library/exams/words/learner-exam";
import { db, foundRow, matching, tables } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import {
  examBlueprintFixture,
  sourceChangeNoticeFixture,
  sourceFixture,
} from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { NoObjectGeneratedError } from "ai";
import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { mockSession } from "../../../../../packages/core/src/_test-utils/mock-session";
import {
  EGE_ROW,
  EGE_WORDS,
} from "../../../../../packages/core/src/library/exams/words/_test-utils/ege-exam";
import { POST as postExamChoice } from "../../app/v1/goals/[goalId]/plan/exam-choices/route";
import { taskResult } from "../_test-utils/recorded-outputs";
import { ensureExamWords } from "./steps/exam-words-steps";

vi.mock("@zoonk/core/users/get-session", () => import("@/_test-utils/account-session"));

describe("a refused exam wording", () => {
  it("reaches an owed exam after a full page of refused batches", async () => {
    const user = await userFixture();
    const prefix = crypto.randomUUID().slice(0, -4);
    const cursor = `${prefix}0000`;

    const exams = await Promise.all(
      Array.from({ length: 51 }, async (_, index) => {
        const id = prefix + (index + 1).toString(16).padStart(4, "0");
        const exam = await examBlueprintFixture({ ...EGE_ROW, id });
        await goalFixture({ examBlueprintId: id, kind: "exam", language: "en", userId: user.id });
        return exam.id;
      }),
    );

    const first = exams[0]!;
    const owed = exams.at(-1)!;

    vi.mocked(translateExamWords).mockRejectedValue(
      new NoObjectGeneratedError({
        finishReason: "content-filter",
        response: {} as never,
        text: "",
        usage: {} as never,
      }),
    );

    await expect(
      ensureExamWords({
        analytics: { contentScope: "shared" },
        examBlueprintId: first,
        language: "en",
        wait: "later",
      }),
    ).rejects.toThrow();

    const failed = foundRow(
      await db.query.examBlueprintWords.findFirst({
        where: { examBlueprintId: first, language: "en" },
      }),
    );

    await db
      .insert(tables.examBlueprintWords)
      .values(
        exams
          .slice(1, -1)
          .map((examBlueprintId) => ({
            examBlueprintId,
            language: "en",
            wordingFailedAt: failed.wordingFailedAt,
            wordingInput: failed.wordingInput,
          })),
      );

    const page = await listOwedExamWords(cursor);

    expect(page).toContainEqual({ examBlueprintId: owed, language: "en" });
    expect(page.some((pair) => exams.slice(0, -1).includes(pair.examBlueprintId))).toBe(false);
    expect(translateExamWords).toHaveBeenCalledOnce();
  });

  it.each(["new caption", "next day"] as const)(
    "skips the sweep and POST until %s",
    async (change) => {
      const exam = await examBlueprintFixture(EGE_ROW);
      const user = await userFixture();
      const key = { examBlueprintId: exam.id, language: "en" };
      const goal = await goalFixture({ ...key, kind: "exam", userId: user.id });
      mockSession(user.id);

      const post = () =>
        postExamChoice(
          new NextRequest(`http://localhost/v1/goals/${goal.id}/plan/exam-choices`, {
            body: JSON.stringify({ group: "Options", subjects: ["Physics"], timeZone: "UTC" }),
            method: "POST",
          }),
          { params: Promise.resolve({ goalId: goal.id }) },
        );

      const word = () =>
        ensureExamWords({ ...key, analytics: { contentScope: "shared" }, wait: "later" });

      vi.mocked(translateExamWords).mockRejectedValue(
        new NoObjectGeneratedError({
          finishReason: "content-filter",
          response: {} as never,
          text: "",
          usage: {} as never,
        }),
      );

      const initial = await Promise.all([post(), post()]);

      expect(initial.map((response) => response.status)).toStrictEqual([500, 500]);
      expect(translateExamWords).toHaveBeenCalledOnce();

      vi.mocked(translateExamWords).mockClear();

      await expect(listOwedExamWords(null)).resolves.not.toContainEqual(key);

      await expect(loadLearnerBlueprint({ ...key, wording: "read" })).resolves.toMatchObject({
        name: exam.name,
      });

      const response = await post();

      expect(response.status).toBe(500);
      await expect(response.json()).resolves.toMatchObject({ error: { code: "INTERNAL_ERROR" } });
      await expect(word()).rejects.toThrow();
      expect(translateExamWords).not.toHaveBeenCalled();

      if (change === "new caption") {
        const source = await sourceFixture();

        await sourceChangeNoticeFixture({
          examBlueprintId: exam.id,
          message: "Новая дата",
          sourceId: source.id,
        });
      } else {
        await db
          .update(tables.examBlueprintWords)
          .set({ wordingFailedAt: new Date(Date.now() - 86_400_001) })
          .where(matching.examBlueprintWords({ ...key }));
      }

      await expect(listOwedExamWords(null)).resolves.toContainEqual(key);

      vi.mocked(translateExamWords).mockResolvedValue(
        taskResult({ words: { ...EGE_WORDS, "Новая дата": "New date" } }),
      );

      await Promise.all([word(), word()]);

      expect(translateExamWords).toHaveBeenCalledOnce();
      await expect(listOwedExamWords(null)).resolves.not.toContainEqual(key);
    },
  );
});
