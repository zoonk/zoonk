import "server-only";
import {
  type WritingPromptOutput,
  writeWritingPrompt,
} from "@zoonk/ai/tasks/items/write-writing-prompt";
import { db, sameAs, tables } from "@zoonk/db";
import { scopeIdentityKey } from "@zoonk/utils/identity-key";
import { type listPracticeWritingTasks } from "../../exams/essays/_utils/practice-writing-tasks";
import { type WritingPrompt, writtenItemSchema } from "../../exams/essays/writing-contract";
import { getWrittenPartMinimum } from "../../exams/scoring/written-points";
import { getAnswerAttemptId } from "../../learner/_utils/answer-once";
import { getWritingSkillIds } from "../../learner/writing-skills";
import { parsePlanGraph } from "../../plans/path/plan-state";
import { toProvenanceData } from "../_utils/library-rows";
import { findExamSkillGraph } from "../curriculum/exam-skill-graph";
import { type WritingSheet } from "../exams/written-grading";
import { createSkill } from "../skills/create-skill";
import { requireWritingPromptSpend } from "./_utils/writing-prompt-spend";
import { type WritingSupplyInput, loadWritingSupply, readWritingPool } from "./writing-prompt-pool";

const WHOLE_ANSWER_WORD_FLOOR = 30;
const SHORT_ANSWER_WORD_FLOOR = 10;
const MINIMUM_WORDS_PER_LINE = 3;
/** An answer that fits a short word limit is never too short to grade. */
const MINIMUM_SHARE_OF_WORDS = 1 / 3;

/** @internal */
export function getWritingPromptId(runId: string, slot: number): string {
  return getAnswerAttemptId({ key: String(slot), questionId: runId, userId: "writing-prompt" });
}

function getAnswerWordFloor({
  classTest,
  lines,
  maxWords = null,
}: {
  classTest: boolean;
  lines: number | null;
  maxWords?: number | null;
}): number {
  if (classTest) {
    return SHORT_ANSWER_WORD_FLOOR;
  }

  return Math.min(
    WHOLE_ANSWER_WORD_FLOOR,
    (lines ?? WHOLE_ANSWER_WORD_FLOOR) * MINIMUM_WORDS_PER_LINE,
    maxWords === null
      ? WHOLE_ANSWER_WORD_FLOOR
      : Math.max(1, Math.floor(maxWords * MINIMUM_SHARE_OF_WORDS)),
  );
}

type PracticeTask = ReturnType<typeof listPracticeWritingTasks>[number];
type LengthLimits = "maxWords" | "minLines" | "minWords";

type Task = Omit<PracticeTask, LengthLimits | "paper" | "subjects"> &
  Partial<Pick<PracticeTask, LengthLimits>>;

function stepAwards(points: number, steps: readonly string[]) {
  const last = steps.length - 1;

  return steps.map((text, index) => ({
    points: index === last ? points : Math.round((points * index * 100) / last) / 100,
    text,
  }));
}

/** A key's aspects as the sheet keeps them: points only under a pointed criterion with no board scale, split evenly across the aspect's steps. */
export function keyAspects({
  aspects,
  grading,
}: {
  aspects: readonly (Omit<WritingPromptOutput["aspects"][number], "kind" | "steps"> &
    Partial<Pick<WritingPromptOutput["aspects"][number], "kind" | "steps">>)[];
  grading: Pick<WritingSheet, "criteria">;
}) {
  const scaled = new Set(grading.criteria.flatMap(({ awards, id }) => (awards ? [id] : [])));

  return aspects.map(({ steps, ...aspect }) => {
    const points =
      grading.criteria.length > 0 && !scaled.has(aspect.criterionId) ? aspect.points : null;

    return {
      ...aspect,
      ...(points !== null && steps && steps.length > 1 && { awards: stepAwards(points, steps) }),
      points,
    };
  });
}

export function promptContent({
  data,
  partMinimum,
  skills,
  task,
  placement,
}: {
  data: WritingPromptOutput;
  partMinimum?: WritingPrompt["partMinimum"];
  placement?: { chosenSubjects?: string[]; subject?: string };
  skills: { id: string; name: string }[];
  task: Task;
}) {
  const { grading } = task;

  const criteria =
    grading.criteria.length > 0
      ? grading.criteria.map(({ id, points, text: name }) => ({ id, name, points }))
      : data.criteria.map((criterion) => ({ ...criterion, points: null }));

  const criterionIds = new Set(criteria.map(({ id }) => id));
  const assessedSkillIds = [...new Set(data.assessedSkillIds)];

  if (
    assessedSkillIds.some((id) => !skills.some((skill) => skill.id === id)) ||
    data.aspects.some(({ criterionId }) => !criterionIds.has(criterionId)) ||
    criterionIds.size !== criteria.length
  ) {
    throw new Error("Writing prompt does not match its criteria or candidate skills.");
  }

  const writing = writtenItemSchema.parse({
    aspects: keyAspects({ aspects: data.aspects, grading }),
    assessedSkillIds,
    criteria,
    grading,
    keySource: "practiceKey",
    lines: task.lines,
    maxWords: task.maxWords,
    minLines: task.minLines,
    minWords: task.minWords,
    minimumWords: getAnswerWordFloor({
      classTest: !task.minutes && task.key === "class-short-answer",
      lines: task.lines,
      maxWords: task.maxWords,
    }),
    part: task.section,
    ...(partMinimum && { partMinimum }),
    points: task.points,
    ...placement,
    taskKey: task.key,
    title: data.title,
  });

  return {
    context: data.context,
    keyPoints: data.keyPoints,
    question: data.question,
    rubric: criteria.map(({ name }) => ({ criterion: name, description: name, points: null })),
    sampleOutline: data.sampleOutline,
    writing,
  };
}

export async function writeWritingItem({
  input,
  poolToken,
  runId,
  slot,
}: {
  input: WritingSupplyInput;
  poolToken: string;
  runId: string;
  slot: number;
}) {
  const itemId = getWritingPromptId(runId, slot);

  const alreadySaved = await db.query.items.findFirst({
    columns: { id: true },
    where: { id: itemId },
  });

  if (alreadySaved) {
    return;
  }

  const supply = await loadWritingSupply(input, poolToken);

  if (!supply || supply.missing === 0) {
    return;
  }

  await requireWritingPromptSpend({ runId, slot, userId: input.userId });

  const { blueprint, goal, scope, structure, task } = supply;

  const saved = blueprint.ownerId
    ? null
    : await findExamSkillGraph({ examBlueprintId: blueprint.id, language: goal.language });

  const graph = parsePlanGraph(saved?.graph ?? goal.plan?.graph);

  const writtenSkills = getWritingSkillIds({ graph, section: task.section, structure });

  const skillIds =
    writtenSkills.size > 0 || !blueprint.ownerId
      ? writtenSkills
      : new Set(graph.skills.map(({ skillId }) => skillId));

  const skills = await db.query.skills.findMany({
    columns: { id: true, name: true },
    where: {
      id: { in: [...skillIds] },
      language: goal.language,
      mergedIntoId: { isNull: true },
      ownerId: sameAs(blueprint.ownerId),
      visibility: blueprint.visibility,
    },
  });

  if (skills.length === 0) {
    const { skill } = await createSkill({
      country: blueprint.country,
      description: task.description,
      example: null,
      identityKey: scopeIdentityKey({
        key: `written-task:${blueprint.id}:${task.key}`,
        ownerId: blueprint.ownerId,
      }),
      language: goal.language,
      level: null,
      name: task.description,
      ownerId: blueprint.ownerId,
      provenance: blueprint,
      targetLanguage: null,
      teamId: null,
    });

    skills.push({ id: skill.id, name: skill.name });
  }

  const pool = await readWritingPool({
    blueprintId: blueprint.id,
    language: goal.language,
    scope,
    taskKey: task.key,
  });

  // The writer's prompt doesn't name these limits, so it isn't sent them.
  const {
    maxWords: _maxWords,
    minLines: _minLines,
    minWords: _minWords,
    paper: _paper,
    subjects: _subjects,
    ...writtenTask
  } = task;

  const { data, provenance } = await writeWritingPrompt({
    analytics: { distinctId: input.userId, goalId: input.goalId },
    input: {
      ...(blueprint.board && { board: blueprint.board }),
      choices: scope.choices,
      exam: blueprint.name,
      language: goal.language,
      skills: skills.map(({ id, name }) => ({ id, name })),
      subject: pool.subject,
      task: writtenTask,
      usedTitles: pool.usedTitles,
    },
    shared: blueprint.visibility === "public",
    wait: input.wait ?? "learner",
  });

  const content = promptContent({
    data,
    partMinimum: getWrittenPartMinimum({ structure, taskKey: task.key }),
    placement: pool.placement,
    skills,
    task,
  });

  const [skillId] = content.writing.assessedSkillIds;

  if (!skillId) {
    throw new Error("A writing prompt must assess a skill.");
  }

  await db
    .insert(tables.items)
    .values({
      ...toProvenanceData(provenance),
      content,
      examBlueprintId: blueprint.id,
      format: "essay",
      id: itemId,
      language: goal.language,
      skillId,
    })
    .onConflictDoNothing();
}
