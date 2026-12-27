import { foundRow, tables } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";
import { workInSchool } from "../access/work-in-school";
import { findPlace } from "../places/find-place";
import { seededId } from "../seed/seeded-ids";
import { type OwnClass } from "../teaching/own-plan";
import { toQuestion } from "../tests/own-question";
import { FIRST_VERSION } from "../work/assignment-content";
import { makeVersion } from "../work/make-version";
import { toJson } from "../work/to-json";
import { findStages } from "../writing/early-writing";
import { type WorldPlace } from "./school-world";

/** A class with nothing written in it. */
export const BLANK_CLASS: OwnClass = {
  hasCheck: true,
  hasWorksheet: true,
  links: [],
  minutes: 50,
  plan: {
    activity: {
      answer: "",
      groupSize: null,
      groups: "",
      prepare: null,
      question: "",
      safety: null,
      steps: [],
      title: "",
      trouble: "",
    },
    ahead: "",
    behind: "",
    bring: [],
    goal: "",
    mistakes: [],
    rooms: { projector: [], tablets: [] },
    steps: [],
    title: "",
  },
};

export function getOwnTestId({ classSubjectId }: Pick<WorldPlace, "classSubjectId">): string {
  return seededId(classSubjectId, "own test");
}

/** On a day of its own, away from the plan every other case changes. */
export function getOwnVersionId({ classSubjectId }: Pick<WorldPlace, "classSubjectId">): string {
  return seededId(classSubjectId, "own version");
}

/** How each child of the class writes, which their families were shown, so another's page in an answer is caught. */
async function addStageChecks(
  db: SchoolsDb,
  {
    classId,
    classSubjectId,
    teacherId,
  }: Record<"classId" | "classSubjectId" | "teacherId", string>,
) {
  const id = seededId(classSubjectId, "early writing");

  const { key = "", stages = [] } =
    findStages({ language: "en", place: findPlace({ code: "default" }) }) ?? {};

  const point = { code: null, criterion: "", description: "", id, key, stages, steps: null };

  foundRow(
    await db
      .insert(tables.assignments)
      .values({
        classId,
        classSubjectId,
        content: toJson({ language: "en", prompt: "", rubric: [point] }),
        id,
        kind: "writing",
      })
      .returning(),
  );

  const enrollments = await db.query.enrollments.findMany({ where: { classId } });

  await db
    .insert(tables.works)
    .values(
      enrollments.map(({ id: enrollmentId, personId }) => ({
        assignmentId: id,
        classId,
        decision: toJson({
          again: false,
          byId: teacherId,
          points: [{ id, level: 2, reason: "", span: null }],
        }),
        enrollmentId,
        fileUrls: [`schools/work/${id}/${personId}.webp`],
        personId,
        sentAt: new Date(),
        state: "finished" as const,
      })),
    );
}

/**
 * A test one teacher gave a class, a plan they changed and a check of how each child writes, so whoever else finds
 * one is caught.
 */
export async function addOwnWork(
  place: WorldPlace,
  { teacherId }: { teacherId: string },
): Promise<void> {
  const { classId, classSubjectId, ownItemId, schoolId } = place;
  const assignmentId = getOwnTestId(place);

  const question = toQuestion({
    byId: teacherId,
    language: "en",
    own: { kind: "written", sample: "", text: "Where does our river end?" },
    skillId: null,
  });

  const questions = [question];

  const versions = {
    [FIRST_VERSION]: makeVersion({ assignmentId, letter: FIRST_VERSION, questions }),
  };

  await workInSchool(schoolId, async ({ db }) => {
    await addStageChecks(db, { classId, classSubjectId, teacherId });

    await db
      .insert(tables.assignments)
      .values({
        classId,
        classSubjectId,
        content: toJson({ questions, versions }),
        givenById: teacherId,
        id: assignmentId,
        kind: "test",
        rules: { isFirst: false },
        title: "Our river",
      });

    await db
      .insert(tables.classSessions)
      .values({
        classSubjectId,
        day: new Date("2026-09-21"),
        id: getOwnVersionId(place),
        itemIds: [ownItemId],
        ownPlan: toJson({
          byIds: [teacherId],
          content: BLANK_CLASS,
          revision: 0,
          said: null,
          was: [],
        }),
        planId: seededId(classSubjectId, "shared plan"),
      });
  });
}
