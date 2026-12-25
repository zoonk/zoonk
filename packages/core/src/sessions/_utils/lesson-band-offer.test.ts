import { db, eq, foundRow, tables } from "@zoonk/db";
import { languageGoalFixture } from "@zoonk/testing/fixtures/language";
import { attemptFixture } from "@zoonk/testing/fixtures/learner";
import { learningEventFixture } from "@zoonk/testing/fixtures/learning-events";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { describe, expect, it } from "vitest";
import { mockSession } from "../../_test-utils/mock-session";
import { writeLanguageStepEvidence } from "../../language/levels/record-language-evidence";
import { startTestOut } from "../../learner/test-out/start-test-out";
import { recordLessonWindowAnswer } from "./record-lesson-window";

describe("language lesson placement offers", () => {
  it.each([
    { from: 2.5, offer: { kind: "levelTestOut", level: "B2" }, outlined: true, starts: "write" },
    { from: 2.5, offer: { kind: "quick" }, outlined: false, starts: "nothingToSkip" },
    { from: 2, offer: { kind: "quick" }, outlined: true, starts: "nothingToSkip" },
  ])(
    "selects the offer when an easy window closes from score $from with outlines $outlined",
    async ({ from, offer, outlined, starts }) => {
      const {
        goal,
        lessons: [lesson],
        items,
        skills,
        user,
      } = await languageGoalFixture();

      const [upcoming] = items.slice(2);
      const [skill, , nextSkill] = skills;

      if (!lesson || !skill || !upcoming || !nextSkill || !goal.targetLanguage) {
        throw new Error("Expected a language lesson");
      }

      const language = goal.targetLanguage;
      const userId = user.id;

      const [step, event] = await Promise.all([
        libraryStepFixture({ kind: "multipleChoice", lessonId: lesson.id }),
        learningEventFixture({ contentIds: { lessonId: lesson.id }, userId }),
        db
          .update(tables.skills)
          .set({ cefrLevel: "B2" })
          .where(eq(tables.skills.id, nextSkill.id))
          .returning()
          .then(foundRow),
        ...(outlined
          ? []
          : [
              db
                .update(tables.planItems)
                .set({ chapterId: null, lessonId: null, lessons: 1 })
                .where(eq(tables.planItems.id, upcoming.id))
                .returning()
                .then(foundRow),
            ]),
        db
          .insert(tables.languageSkillLevels)
          .values({
            language,
            livingPlanWindow: {
              closed: {
                at: "2026-11-19T00:00:00.000Z",
                missedSkillIds: [],
                result: "easy",
                score: from,
                streak: 1,
              },
              correct: 19,
              missedSkillIds: [],
              total: 19,
            },
            score: from,
            skill: "reading",
            startScore: from,
            userId,
            windowCeiling: 3.5,
            windowCorrect: 19,
            windowTotal: 19,
          })
          .returning()
          .then(foundRow),
      ]);

      const [attempt, run] = await Promise.all([
        attemptFixture({ skillId: skill.id, stepId: step.id, userId }),
        db
          .update(tables.learningEvents)
          .set({ endedAt: null })
          .where(eq(tables.learningEvents.id, event.id))
          .returning()
          .then(foundRow),
      ]);

      await db.transaction(async (tx) => {
        await writeLanguageStepEvidence(tx, {
          isCorrect: true,
          skill: {
            evidence: { ceiling: 3.5, correct: 1, total: 1 },
            language,
            skill: "reading",
            startScore: from,
            userId,
          },
          word: null,
        });

        await recordLessonWindowAnswer(tx, { attempt, kind: step.kind, lessonId: lesson.id, run });
      });

      await expect(
        db.query.learningEvents.findFirst({ where: { id: run.id } }),
      ).resolves.toMatchObject({ contentIds: { placementOffer: { ...offer, goalId: goal.id } } });

      mockSession(userId);

      await expect(
        startTestOut({ goalId: goal.id, scope: { level: "B2" } }),
      ).resolves.toMatchObject({ status: starts });

      await expect(
        db.query.languageSkillLevels.findFirst({ where: { language, skill: "reading", userId } }),
      ).resolves.toMatchObject({ livingPlanWindow: { closed: { score: from + 0.5, streak: 2 } } });
    },
  );
});
