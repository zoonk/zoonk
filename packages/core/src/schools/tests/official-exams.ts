import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { z } from "zod";
import { SCHOOL_LIBRARY_CACHE_TAG } from "../../cache/tags";
import { type SharedExam, getSharedExam } from "../../exams/papers/shared-exam";
import { findSubjectPaper, pickSubjectPaper } from "../../exams/papers/subject-paper";
import { listExamAsks } from "../library/exam-lists";
import { findPlace } from "../places/find-place";
import { type OfficialExam } from "../places/official-exam-schema";
import { ruleFor, rulesFor } from "../places/rule-for";
import { type seeToGive } from "../work/see-to-give";
import { listCandidates } from "./list-candidates";
import { pickInTurns, pickListed } from "./pick-exam";
import { MOST_QUESTIONS } from "./test-rules";

type Room = NonNullable<z.output<typeof seeToGive.output>>;

const examToGiveSchema = z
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

export type ExamToGive = z.output<typeof examToGiveSchema>;

/** An exam's questions for one class, picked by the exam's own numbers. */
export type ExamDraft = ExamToGive & {
  /** By question, the code of its own list it was picked for. Empty for one with no codes. */
  askOf: Record<string, string>;
  examBlueprintId: string | null;
  framework: string | null;
  gradeKey: string;
  itemIds: string[];
};

/** All an exam's paper depends on. What the class was asked before only changes which questions, never how many. */
type ExamRoom = Pick<Room, "askedItemIds" | "gradeKeys" | "languages" | "place" | "subjectKey">;

type Wanted = { age: number; gradeKey: string; room: ExamRoom };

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
}: Pick<ExamDraft, "askOf" | "examBlueprintId" | "framework" | "gradeKey" | "itemIds" | "part"> & {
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
  { age, gradeKey, room }: Wanted,
): Promise<ExamDraft | null> {
  const part = exam.parts[room.subjectKey];
  const shared = part ? await findExam({ exam, room }) : null;
  const paper = part && shared && findSubjectPaper({ exam: shared, part });

  if (!paper) {
    return null;
  }

  const { option, skillIds } = paper;
  const { examBlueprintId } = shared;
  const candidates = await listCandidates({ age, examBlueprintId, skillIds });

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
    askOf: {},
    exam,
    examBlueprintId,
    framework: null,
    gradeKey,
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
  room: ExamRoom;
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
    skillIds: [...new Set(asks.flatMap(({ skillIds }) => skillIds))],
  });

  const picked = pickListed({
    askedItemIds: new Set(room.askedItemIds),
    asks,
    candidates: candidates.filter(
      ({ format, options }) => format === "multipleChoice" && options === choices,
    ),
    questions,
  });

  return toDraft({
    askOf: Object.fromEntries(picked.map(({ askId, itemId }) => [itemId, askId])),
    exam,
    examBlueprintId: null,
    framework,
    gradeKey,
    itemIds: picked.map(({ itemId }) => itemId),
    minutes,
    part: null,
    questions,
  });
}

/** The official exams a class of this age sits in this subject, with the questions each would have now. */
async function readDrafts({
  age,
  examKey,
  room,
}: {
  age: number;
  /** One of them alone. */
  examKey?: string;
  room: ExamRoom;
}): Promise<ExamDraft[]> {
  const { exams: all, stages } = findPlace({ code: room.place });
  const exams = all.filter(({ key }) => examKey === undefined || key === examKey);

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

/** For making the test: from the bank as it is now, with what the class wasn't asked first. */
export async function draftExam({
  examKey,
  room,
}: {
  examKey: string;
  room: Room;
}): Promise<ExamDraft | null> {
  const age = getYoungestStudent(room);
  const [draft = null] = age === null ? [] : await readDrafts({ age, examKey, room });
  return draft;
}

/**
 * For the page a test starts on, the same for every class of a grade. Lessons and mocks add and retire questions
 * all day and tell nobody, so it's kept for an hour, never until something changes.
 */
async function getOffers({
  age,
  ...room
}: Omit<ExamRoom, "askedItemIds"> & { age: number }): Promise<ExamToGive[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(SCHOOL_LIBRARY_CACHE_TAG);

  const drafts = await readDrafts({ age, room: { ...room, askedItemIds: [] } });
  return drafts.map((draft) => examToGiveSchema.parse(draft));
}

/** The official exams this class sits, those with something to ask. */
export async function listExamsToGive(room: Room): Promise<ExamToGive[]> {
  const age = getYoungestStudent(room);
  const { gradeKeys, languages, place, subjectKey } = room;
  return age === null ? [] : getOffers({ age, gradeKeys, languages, place, subjectKey });
}
