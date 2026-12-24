import "server-only";
import { z } from "zod";
import { type SharedExam, getSharedExam } from "../../exams/papers/shared-exam";
import { findSubjectPaper, pickSubjectPaper } from "../../exams/papers/subject-paper";
import { countOptions } from "../../library/exams/exam-choice-format";
import { listExamAsks } from "../curricula/exam-lists";
import { findPlace } from "../places/find-place";
import { type OfficialExam } from "../places/official-exam-schema";
import { ruleFor, rulesFor } from "../places/rule-for";
import { type seeToGive } from "../work/see-to-give";
import { listCandidates } from "./list-candidates";
import { pickInTurns, pickListed } from "./pick-exam";
import { MOST_QUESTIONS } from "./test-rules";

type Room = NonNullable<z.output<typeof seeToGive.output>>;

export const examToGiveSchema = z
  .object({
    key: z.string(),
    /** For as many questions as there are, at the real one's pace. */
    minutes: z.int(),
    name: z.string(),
    /** What its notice calls the part this subject is. Null for an exam of the subject alone. */
    part: z.string().nullable(),
    /** How many can be asked now, of how many the real one asks. */
    questions: z.int(),
    realQuestions: z.int(),
  })
  .meta({ id: "ExamToGive" });

/** An exam's questions for one class, picked by the exam's own numbers. */
export type ExamDraft = z.output<typeof examToGiveSchema> & {
  examBlueprintId: string | null;
  framework: string | null;
  itemIds: string[];
};

type Wanted = { age: number; gradeKey: string; room: Room };

/** The youngest here, whom every question must suit. */
function getYoungestStudent({ students }: Room): number | null {
  const ages = students.flatMap(({ age }) => age ?? []);
  return ages.length > 0 ? Math.min(...ages) : null;
}

function toDraft({
  exam: { key, name },
  itemIds,
  minutes,
  part,
  questions,
  ...from
}: Pick<ExamDraft, "examBlueprintId" | "framework" | "itemIds" | "part"> & {
  exam: OfficialExam;
  minutes: number;
  questions: number;
}): ExamDraft {
  return {
    ...from,
    itemIds,
    key,
    minutes: Math.max(1, Math.round((minutes * itemIds.length) / questions)),
    name,
    part,
    questions: itemIds.length,
    realQuestions: questions,
  };
}

/** One learners prepare for: its numbers, and the questions already written in its shape. */
async function draftPrepared(
  exam: Extract<OfficialExam, { kind: "prepared" }>,
  { age, room }: Wanted,
): Promise<ExamDraft | null> {
  const part = exam.parts[room.subjectKey];
  const shared = part ? await findExam({ exam, room }) : null;
  const paper = part && shared && findSubjectPaper({ exam: shared, part });

  if (!paper) {
    return null;
  }

  const { option, skillIds } = paper;
  const { examBlueprintId } = shared;
  const candidates = await listCandidates({ age, examBlueprintId, isExam: true, skillIds });

  const itemIds = pickSubjectPaper({
    candidates: pickInTurns({
      askedItemIds: new Set(room.askedItemIds),
      candidates,
      groups: groupByTopic({ shared, skillIds }),
    }),
    exam: shared,
    option,
  });

  return toDraft({
    exam,
    examBlueprintId,
    framework: null,
    itemIds: itemIds.slice(0, MOST_QUESTIONS),
    minutes: option.minutes,
    part: option.area ?? null,
    questions: option.questions,
  });
}

function findExam({
  exam: { names },
  room: { languages, place },
}: {
  exam: Extract<OfficialExam, { kind: "prepared" }>;
  room: Room;
}): Promise<SharedExam | null> {
  const [country = place] = place.split("-", 1);
  return getSharedExam({ country, language: languages[0] ?? "en", names });
}

/** The skills of each thing its notice asks, so a short paper still goes through all of them. */
function groupByTopic({
  shared,
  skillIds,
}: {
  shared: SharedExam;
  skillIds: readonly string[];
}): string[][] {
  const asked = new Set(skillIds);
  const own = shared.skills.filter(({ skillId }) => asked.has(skillId));

  return [...Map.groupBy(own, ({ topics }) => topics[0] ?? "").values()].map((skills) =>
    skills.map(({ skillId }) => skillId),
  );
}

/** One with a list of its own: its numbers are in the place's file, and each of its codes leads to questions. */
async function draftListed(
  exam: Extract<OfficialExam, { kind: "listed" }>,
  { age, gradeKey, room }: Wanted,
): Promise<ExamDraft | null> {
  const { stages } = findPlace({ code: room.place });
  const { subjectKey } = room;

  const paper = ruleFor({
    grade: gradeKey,
    rules: exam.papers.filter(({ subjects }) => subjects.includes(subjectKey)),
    stages,
  });

  if (!paper) {
    return null;
  }

  const { choices, minutes, questions } = paper;
  const { framework } = exam;
  const asks = await listExamAsks({ framework, gradeKey, subjectKey });

  const candidates = await listCandidates({
    age,
    isExam: true,
    skillIds: [...new Set(asks.flatMap(({ skillIds }) => skillIds))],
  });

  const itemIds = pickListed({
    askedItemIds: new Set(room.askedItemIds),
    asks,
    candidates: candidates.filter(
      ({ content, format }) => format === "multipleChoice" && countOptions(content) === choices,
    ),
    questions,
  });

  return toDraft({
    exam,
    examBlueprintId: null,
    framework,
    itemIds,
    minutes,
    part: null,
    questions,
  });
}

/** The official exams students of this class sit in this subject, with the questions each would have today. */
export async function draftExams(room: Room): Promise<ExamDraft[]> {
  const age = getYoungestStudent(room);
  const { exams, stages } = findPlace({ code: room.place });

  if (age === null) {
    return [];
  }

  const drafts = await Promise.all(
    exams.flatMap((exam) => {
      const gradeKey = room.gradeKeys.find(
        (grade) => rulesFor({ grade, rules: [exam], stages }).length > 0,
      );

      if (gradeKey === undefined) {
        return [];
      }

      const wanted = { age, gradeKey, room };
      return [exam.kind === "prepared" ? draftPrepared(exam, wanted) : draftListed(exam, wanted)];
    }),
  );

  return drafts.filter((draft) => draft !== null).filter(({ itemIds }) => itemIds.length > 0);
}
