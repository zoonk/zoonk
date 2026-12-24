import "server-only";
import { and, prisma } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import {
  type ExamAnswerFormat,
  getAreaFormat,
  getMockFormatMix,
} from "../exams/mocks/mock-format-mix";
import { readLearnerExamContent } from "../library/exams/words/learner-exam";
import { ANY_NUMBER } from "../library/items/_utils/numeric-entry";
import { ITEM_WRITING_SKILL } from "../library/items/item-writing-skill";
import { takesNumericAnswers } from "../library/items/numeric-skills";
import { listPastQuestionExamples } from "../library/items/past-question-examples";
import { LIBRARY_BANK } from "../library/items/question-bank";
import { loadUsedSituations } from "../library/items/used-situations";
import { getSkillArea } from "../plans/path/graph-areas";
import { readItemExamPlan, toItemExam } from "./item-exam";
import { type PlacementItemSkill } from "./placement-item-skills";

const EXAM_FORMAT_SKILLS = 3;

function isInAnswerFormat({
  answerFormat,
  content,
}: {
  answerFormat: ExamAnswerFormat;
  content: unknown;
}): boolean {
  const fields = isJsonObject(content) ? content : {};

  return answerFormat.format === "numeric"
    ? JSON.stringify(fields.entry ?? ANY_NUMBER) === JSON.stringify(answerFormat.entry)
    : fields.select === answerFormat.select;
}

export type ExamFormatPick = {
  answerFormat: ExamAnswerFormat;
  skill: PlacementItemSkill;
  style: string | null;
};

type SkillRow = {
  area: string | null;
  description: string;
  id: string;
  isQuantitative: boolean | null;
  items: { content: unknown; examBlueprintId: string | null; format: string }[];
  language: string;
  level: PlacementItemSkill["level"];
  name: string;
  ownerId: string | null;
  targetLanguage: string | null;
};

function needsAnswerFormat({
  answerFormat,
  blueprintId,
  skill,
}: {
  answerFormat: ExamAnswerFormat;
  blueprintId: string;
  skill: SkillRow;
}): boolean {
  const ofFormat = skill.items.filter((item) => item.format === answerFormat.format);

  const written = ofFormat.some(
    (item) =>
      item.examBlueprintId === blueprintId &&
      isInAnswerFormat({ answerFormat, content: item.content }),
  );

  return !written && (answerFormat.format === "multipleChoice" || takesNumericAnswers(skill));
}

function isKnownInFormat({
  answerFormat,
  skill,
}: {
  answerFormat: ExamAnswerFormat;
  skill: SkillRow;
}): boolean {
  return (
    answerFormat.format === "multipleChoice" ||
    skill.isQuantitative === true ||
    skill.items.some((item) => item.format === "numeric")
  );
}

/** Workflow bridge: goalId must come from the goal created by the authenticated public boundary. */
export async function pickExamFormatSkills({
  goalId,
}: {
  goalId: string;
}): Promise<ExamFormatPick[]> {
  const plan = await readItemExamPlan(goalId);

  if (!plan) {
    return [];
  }

  const { blueprint, firstRound, graph, listening } = plan;

  const structure = readLearnerExamContent(blueprint).structure;
  const formats = getMockFormatMix(structure).filter((format) => format.writer.kind === "item");

  if (formats.length === 0) {
    return [];
  }

  const rankedSkills = graph.skills
    .filter((skill) => skill.round === firstRound && !listening.has(skill.skillId))
    .toSorted((a, b) => (b.weight ?? 0) - (a.weight ?? 0));

  const ranked = rankedSkills.map((skill) => skill.skillId);

  const areas = new Map(rankedSkills.map((skill) => [skill.skillId, getSkillArea(skill)]));

  const rows = await prisma.orm.public.Skill.where((skill) => skill.id.in(ranked))
    .select(...ITEM_WRITING_SKILL, "isQuantitative")
    .include("items", (items) =>
      items
        .where((item) =>
          and(item.format.in(["multipleChoice", "numeric"]), item.mockOnly.eq(false)),
        )
        .select("content", "examBlueprintId", "format"),
    )
    .all();

  const skills = ranked.flatMap((id) => {
    const row = rows.find((candidate) => candidate.id === id);
    return row ? [{ ...row, area: areas.get(id) ?? null }] : [];
  });

  const exam = toItemExam(blueprint);

  const picks = formats.flatMap((format) =>
    skills
      .flatMap((skill) => {
        const own = getAreaFormat({ area: skill.area, format, structure });
        const answerFormat = own?.writer.kind === "item" ? own.writer.answerFormat : null;

        return own &&
          answerFormat &&
          needsAnswerFormat({ answerFormat, blueprintId: blueprint.id, skill })
          ? [{ answerFormat, own, skill }]
          : [];
      })
      .toSorted(
        (a, b) =>
          Number(isKnownInFormat({ answerFormat: b.answerFormat, skill: b.skill })) -
          Number(isKnownInFormat({ answerFormat: a.answerFormat, skill: a.skill })),
      )
      .slice(0, EXAM_FORMAT_SKILLS)
      .map(({ answerFormat, own, skill: { area: _area, items: _items, ...skill } }) => ({
        answerFormat,
        skill,
        style: own.style,
      })),
  );

  const usedSituations = await loadUsedSituations({
    bank: LIBRARY_BANK,
    examBlueprintId: blueprint.id,
    includeMockReserve: true,
    skillIds: picks.map(({ skill }) => skill.id),
  });

  return Promise.all(
    picks.map(async ({ answerFormat, skill, style }) => {
      const pastQuestions = await listPastQuestionExamples({
        examBlueprintId: blueprint.id,
        skillIds: [skill.id],
      });

      return {
        answerFormat,
        skill: {
          ...skill,
          exam: { ...exam, pastQuestions },
          usedSituations: usedSituations.get(skill.id) ?? [],
        },
        style,
      };
    }),
  );
}
