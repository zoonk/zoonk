import { randomUUID } from "node:crypto";
import { tables } from "@zoonk/db";
import { workInSchool } from "../access/work-in-school";
import { seededId } from "../seed/seeded-ids";
import { toDraftContent } from "../tests/hold-test";
import { readTestRules } from "../tests/test-rules";
import { toJson } from "../work/to-json";
import { type CapabilityCase } from "./capability-cases";
import { type WorldPlace } from "./school-world";
import { wheelQuestion } from "./wheel-question";

function getRoundIds({
  classSubjectId,
  schoolId,
}: Pick<WorldPlace, "classSubjectId" | "schoolId">) {
  return {
    copyId: seededId(classSubjectId, "copy"),
    roundId: seededId(schoolId, "round"),
    roundTestId: seededId(schoolId, "round test"),
  };
}

/** A test the school's office gave its classes, with this one's copy, so whoever else finds either is caught. */
export async function addRound(place: WorldPlace): Promise<void> {
  const { classId, classSubjectId, schoolId } = place;
  const { copyId, roundId, roundTestId } = getRoundIds(place);
  const content = toDraftContent([wheelQuestion({ skillId: null })]);
  const [firstDay, lastDay] = ["2026-09-14", "2026-09-18"] as const;

  await workInSchool(schoolId, async ({ db }) => {
    await db
      .insert(tables.testRounds)
      .values({
        firstDay: new Date(firstDay),
        givenAt: new Date(firstDay),
        id: roundId,
        lastDay: new Date(lastDay),
        revision: 1,
        title: "September test",
      })
      .onConflictDoNothing();

    await db
      .insert(tables.roundTests)
      .values({ content, gradeKey: "6", id: roundTestId, roundId, subjectKey: "math" })
      .onConflictDoNothing();

    await db
      .insert(tables.assignments)
      .values({
        classId,
        classSubjectId,
        content,
        gradeKey: "6",
        id: copyId,
        kind: "test",
        roundRevision: 1,
        roundTestId,
        rules: toJson({
          ...readTestRules({}),
          round: { ownerId: schoolId, roundId, saysWrong: [] },
          window: { firstDay, lastDay },
        }),
        title: "September test",
      });
  });
}

/** Whoever has the whole school. Its town's office makes its own, and never one inside a school. */
const MAKES = {
  can: ["coordinator", "principal"],
  canElsewhere: ["coordinator", "principal"],
} as const;

/** A town's office reads how far its schools are. */
const LISTS = {
  can: ["coordinator", "principal", "townOffice"],
  canElsewhere: ["coordinator", "principal", "townOffice"],
} as const;

const ofRound = {
  ...MAKES,
  input: (place: WorldPlace) => ({ roundId: getRoundIds(place).roundId }),
};

const askedForRound = (place: WorldPlace) => ({
  about: { roundTestId: getRoundIds(place).roundTestId },
  age: 11,
  ids: [randomUUID()],
});

export const ROUND_CASES: Partial<Record<string, CapabilityCase>> = {
  addRoundTests: {
    ...MAKES,
    input: (place) => ({
      grades: [{ asks: [], gradeKey: "6" }],
      roundId: getRoundIds(place).roundId,
      subjectKey: "math",
    }),
  },
  askRoundQuestions: { ...MAKES, input: askedForRound },
  changeRound: {
    ...MAKES,
    input: (place) => ({
      change: { kind: "title", title: "June test" },
      roundId: getRoundIds(place).roundId,
    }),
  },
  changeRoundTest: {
    ...MAKES,
    input: (place) => ({
      change: { kind: "minutes", minutes: 30 },
      roundTestId: getRoundIds(place).roundTestId,
    }),
  },
  draftRound: { ...MAKES, input: ({ schoolId }) => ({ schoolId, title: "June test" }) },
  dropRound: ofRound,
  fixRoundKey: {
    ...MAKES,
    input: (place) => ({
      questionId: randomUUID(),
      right: 0,
      roundTestId: getRoundIds(place).roundTestId,
    }),
  },
  giveRound: ofRound,
  keepRoundKey: {
    ...MAKES,
    input: (place) => ({ questionId: randomUUID(), roundTestId: getRoundIds(place).roundTestId }),
  },
  listRoundCopies: { ...LISTS, input: ofRound.input, shows: ({ classId }) => classId },
  listRoundRooms: {
    ...LISTS,
    input: ({ schoolId }) => ({ days: null, schoolId }),
    shows: ({ classId }) => classId,
  },
  moveRound: {
    ...MAKES,
    input: (place) => ({ lastDay: "2026-09-21", roundId: getRoundIds(place).roundId }),
  },
  seeAskedForRound: { ...MAKES, input: askedForRound },
  seeRound: ofRound,
  seeRoundTest: { ...MAKES, input: (place) => ({ roundTestId: getRoundIds(place).roundTestId }) },
  seeRounds: { ...MAKES, input: ({ schoolId }) => ({ schoolId }) },
  seeTestsLeft: { ...MAKES, input: ({ schoolId }) => ({ schoolId }) },
  takeBackRound: ofRound,
};
