import { randomUUID } from "node:crypto";
import { type Page, expect } from "@playwright/test";
import { db, foundRow, tables } from "@zoonk/db";
import { getBaseURL } from "@zoonk/e2e/fixtures/base-url";
import { createE2EUser } from "@zoonk/e2e/fixtures/users";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { choiceItemContent, itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import { TWO_AREAS, examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { getStructure, writtenEssayContent } from "./anytime-mock-exams";

const SHORT_ID_LENGTH = 6;
const LOWERCASE_A_CODE_POINT = 97;
const QUESTIONS_PER_SKILL = 4;
const SKILLS_PER_AREA = 2;

type Question = { area: string; right: string; skill: string; wrong: string };

function areaOf(index: number): string {
  return TWO_AREAS[Math.floor(index / SKILLS_PER_AREA)] ?? "";
}

export async function createAnytimeMockLearner({
  plus,
  questionsPerSkill = QUESTIONS_PER_SKILL,
  written = false,
}: {
  plus: boolean;
  /** Fewer than the default leaves the bank short of a full exam. */
  questionsPerSkill?: number;
  written?: boolean;
}) {
  // Numeric-only random suffixes are grouped by Markdown, which changes the fixture lookup key.
  const id = randomUUID()
    .slice(0, SHORT_ID_LENGTH)
    .replaceAll(/[0-9a-f]/gu, (digit) =>
      String.fromCodePoint(LOWERCASE_A_CODE_POINT + Number.parseInt(digit, 16)),
    );

  const [user, blueprint, skills] = await Promise.all([
    createE2EUser(getBaseURL()),
    examBlueprintFixture({
      language: "en",
      name: `Mock Exam ${id}`,
      structure: getStructure({ written }),
    }),
    Promise.all(
      TWO_AREAS.flatMap((area) =>
        Array.from({ length: SKILLS_PER_AREA }, (_, index) =>
          skillFixture({ name: `${area} topic ${index + 1} ${id}` }),
        ),
      ),
    ),
  ]);

  const goal = await goalFixture({
    examBlueprintId: blueprint.id,
    kind: "exam",
    timezone: "UTC",
    title: `Mock Exam ${id}`,
    userId: user.id,
  });

  const plan = await planFixture({
    goalId: goal.id,
    graph: {
      skills: skills.map((skill, index) => ({
        area: areaOf(index),
        lessons: 1,
        name: skill.name,
        round: 0,
        skillId: skill.id,
        weight: null,
      })),
    },
  });

  const questions = skills.flatMap((skill, index) =>
    Array.from({ length: questionsPerSkill }, (_, copy) => ({
      content: choiceItemContent(`${skill.name}, question ${copy + 1}?`),
      skill,
      skillIndex: index,
    })),
  );

  await Promise.all([
    ...skills.map((skill, position) =>
      planItemFixture({
        kind: "lesson",
        planId: plan.id,
        position,
        skillId: skill.id,
        titleSnapshot: `Lesson ${position + 1}`,
      }),
    ),
    ...questions.map((question) =>
      itemFixture({
        content: question.content,
        examBlueprintId: blueprint.id,
        mockOnly: true,
        skillId: question.skill.id,
      }),
    ),
    learningProfileFixture({ activeGoalId: goal.id, userId: user.id }),
    written
      ? itemFixture({
          content: writtenEssayContent(skills[0]?.id ?? ""),
          examBlueprintId: blueprint.id,
          format: "essay",
          skillId: skills[0]?.id ?? "",
        })
      : null,
    plus
      ? db
          .insert(tables.subscriptions)
          .values({ plan: "plus", provider: "zoonk", referenceId: user.id, status: "active" })
          .returning()
          .then(foundRow)
      : null,
  ]);

  const answers = new Map<string, Question>(
    questions.map((question) => [
      question.content.question,
      {
        area: areaOf(question.skillIndex),
        right: question.content.options.find((option) => option.isCorrect)?.text ?? "",
        skill: question.skill.name,
        wrong: question.content.options.find((option) => !option.isCorrect)?.text ?? "",
      },
    ]),
  );

  return { answers, blueprint, goal, plan, skills, user };
}

export function answerForMockHeading<Answer>({
  answers,
  heading,
}: {
  answers: ReadonlyMap<string, Answer>;
  heading: string;
}): Answer {
  const answer = answers.get(heading.replaceAll("\u00A0", " ").trim());

  if (answer === undefined) {
    throw new Error(`No fixture answer for the visible question: ${heading}`);
  }

  return answer;
}

export async function answerMockQuestions({
  answers,
  knows,
  page,
}: {
  answers: Map<string, Question>;
  knows: (question: Question) => boolean;
  page: Page;
}) {
  const main = page.getByRole("main");
  const counter = await page.getByText(/^Question \d+ of \d+/u).textContent();
  const groups = /^Question (?<first>\d+) of (?<total>\d+)/u.exec(counter ?? "")?.groups;
  const first = Number(groups?.first ?? 1);
  const total = Number(groups?.total ?? 0);

  for (let number = first; number <= total; number += 1) {
    // oxlint-disable-next-line no-await-in-loop -- A mock is answered one question at a time.
    await expect(page.getByText(new RegExp(`^Question ${number} of \\d+`, "u"))).toBeVisible();

    const title = main.getByRole("heading", { level: 2 });
    // oxlint-disable-next-line no-await-in-loop -- Each question must be ready before answering it.
    await expect(title).not.toBeEmpty();
    // oxlint-disable-next-line no-await-in-loop -- The question on screen decides the answer.
    const heading = (await title.textContent()) ?? "";
    const question = answerForMockHeading({ answers, heading });

    // oxlint-disable-next-line no-await-in-loop -- One answer, then the next question.
    await page
      .getByRole("radio", { name: knows(question) ? question.right : question.wrong })
      .click();

    const next = page.getByRole("button", { name: "Next" });

    // oxlint-disable-next-line no-await-in-loop -- The section's last question has no Next.
    if (number === total || !(await next.isVisible())) {
      return;
    }

    // oxlint-disable-next-line no-await-in-loop -- Next shows the following question.
    await next.click();
  }
}
