import "server-only";
import { randomUUID } from "node:crypto";
import { type AiGenerationContext } from "@zoonk/ai/provenance/ai-generation-event";
import { generateTestTasks } from "@zoonk/ai/tasks/items/generate-items";
import { solveTestTasks } from "@zoonk/ai/tasks/items/solve-items";
import { type CourseLevel } from "@zoonk/db";
import { seededShuffle } from "@zoonk/utils/seeded-random";
import { getValues } from "../library/items/_utils/math-values";
import { storePlainItems } from "../library/items/create-items";
import { toCheckedItem } from "../library/items/item-checks";
import { checkMathAnswer, withRecordedNumbers } from "../library/items/item-math";
import { type ItemSources } from "../library/items/item-sources";
import { loadTestSkill } from "../library/items/load-test-skill";
import { type SourceVersion } from "../library/sources/content-review-flags";
import { acceptsTestAnswer } from "./typed-answer";

type Written = Awaited<ReturnType<typeof generateTestTasks>>;
type Task = Written["items"][number];
type Solution = Awaited<ReturnType<typeof solveTestTasks>>[number];
const MIN_CARDS = 4;
const MAX_WORDS = 5;

export async function writeTestTasks({
  skillId,
  analytics,
  count,
  level,
  sources,
}: {
  skillId: string;
  analytics: AiGenerationContext;
  count: number;
  level: CourseLevel;
  sources: ItemSources;
}) {
  const { skill, usedSituations } = await loadTestSkill(skillId);
  const { language, country, name, description } = skill;

  const written = await generateTestTasks({
    analytics,
    count,
    country,
    language,
    level,
    purpose: "mock",
    skill: { description, name },
    sources: sources.text,
    unreadLaws: sources.unreadLaws,
    usedSituations,
  });

  return { ...written, language };
}

function cards(values: string[]) {
  const indexes = seededShuffle(
    values.map((_, index) => index),
    randomUUID(),
  );

  return {
    positions: values.map((_, i) => indexes.indexOf(i) + 1),
    shown: indexes.map((i) => values[i] ?? ""),
  };
}

function prepare(item: Task, language: string) {
  const { format, question } = item;

  if (item.format === "typed") {
    if (
      item.acceptedAnswers.length === 0 ||
      item.acceptedAnswers.some(
        (text) => !text.trim() || text.trim().split(/\s+/u).length > MAX_WORDS,
      ) ||
      !acceptsTestAnswer({ ...item, answer: item.sampleAnswer, language })
    ) {
      return null;
    }

    return { positions: null, shown: { context: item.context, format: item.format, question } };
  }

  if (item.format === "numeric") {
    const problem = withRecordedNumbers({ ...item, language, values: getValues(item.math) });

    return problem && item.otherSolutions.length === 0
      ? {
          positions: null,
          shown: { context: problem.context, format: item.format, question: problem.question },
        }
      : null;
  }

  if (format === "order") {
    if (item.steps.length < MIN_CARDS || item.steps.some((step) => !step.trim())) {
      return null;
    }

    const { shown, positions } = cards(item.steps);
    return { positions, shown: { format, question, steps: shown } };
  }

  if (
    item.pairs.length < MIN_CARDS ||
    item.pairs.some((pair) => !pair.left.trim() || !pair.right.trim())
  ) {
    return null;
  }

  const { shown, positions } = cards(item.pairs.map((pair) => pair.right));

  return {
    positions,
    shown: {
      format: item.format,
      left: item.pairs.map((pair) => pair.left),
      question,
      right: shown,
    },
  };
}

function agrees(
  item: Task,
  solution: Solution | undefined,
  positions: number[] | null,
  language: string,
) {
  if (!solution?.unique) {
    return false;
  }

  if (item.format === "typed") {
    return (
      solution.text !== null &&
      acceptsTestAnswer({ acceptedAnswers: item.acceptedAnswers, answer: solution.text, language })
    );
  }

  if (item.format === "numeric") {
    return (
      solution.value !== null &&
      checkMathAnswer({ answer: solution.value, math: item.math, values: getValues(item.math) })
        .isCorrect
    );
  }

  return (
    positions &&
    positions.length === solution.positions?.length &&
    positions.every((position, index) => solution.positions?.[index] === position)
  );
}

export async function checkTestTasks({
  analytics,
  items,
  language,
  sources,
}: {
  analytics: AiGenerationContext;
  items: Task[];
  language: string;
  sources: ItemSources;
}) {
  const candidates = items.flatMap((written, index) => {
    const { item, problems } = toCheckedItem({
      answerFormat: {},
      format: written.format,
      index,
      item: written,
      language,
      optionCount: null,
    });

    const prepared = problems.length === 0 ? prepare(item, language) : null;
    return prepared ? [{ item, ...prepared }] : [];
  });

  if (candidates.length === 0) {
    return [];
  }

  const answers = await solveTestTasks({
    analytics,
    officialText: sources.text,
    questions: candidates.map((candidate) => candidate.shown),
    unreadLaws: sources.unreadLaws,
  });

  return candidates.flatMap(({ item, positions }, i) =>
    agrees(
      item,
      answers.find((a) => a.item === i + 1),
      positions,
      language,
    )
      ? [item]
      : [],
  );
}

export async function saveTestTasks({
  items,
  language,
  provenance,
  scope,
  skillId,
  source,
}: Written & { language: string; scope: string; skillId: string; source: SourceVersion | null }) {
  const groups = Map.groupBy(items, (item) => item.format);

  const saved = await Promise.all(
    [...groups].map(async ([format, batch]) => {
      const { created } = await storePlainItems({
        field: scope,
        format,
        heldFor: "test",
        items: batch,
        language,
        provenance,
        skillId,
        source,
      });

      return created.length;
    }),
  );

  return saved.reduce((total, count) => total + count, 0);
}
