import { randomUUID } from "node:crypto";
import { itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { type SeededAdult } from "../seed/write-school";
import { type TestChange, changeTest, draftTest } from "../tests/draft-test";
import { giveTest } from "../tests/give-test";
import { seeTestPaper } from "../tests/see-paper";
import { seePile } from "../tests/see-pile";
import { seeTest } from "../tests/see-test";
import { makeOneSchool } from "./one-school";
import { signInWithSchoolSession } from "./sign-in";

type Name = readonly [string, string];

export const ANA: Name = ["Ana", "Sol"];
export const BO: Name = ["Bo", "Lund"];
export const CY: Name = ["Cy", "Okafor"];
/** In another class. */
export const DEE: Name = ["Dee", "Haddad"];

export async function ready<Data>(
  answer: Promise<{ data?: Data; reason?: string; status: string }>,
): Promise<NonNullable<Data>> {
  const { data, reason, status } = await answer;

  if (status !== "ready" || data === undefined || data === null) {
    throw new Error(`Expected an answer, not ${status} ${reason ?? ""}`);
  }

  return data;
}

const CHOICES = ["a cart", "a kite", "a drum", "a bell"];

/** Four answers with this one right. */
export function toOptions(right: number) {
  return CHOICES.map((text, index) => ({
    isCorrect: index === right,
    misconception: null,
    reason: "It has wheels.",
    text,
  }));
}

async function makeBankItem({ right, skillId }: { right: number; skillId: string }) {
  const { id } = await itemFixture({
    content: {
      context: null,
      fixedOrder: false,
      image: null,
      options: toOptions(right),
      question: "Which one rolls?",
      select: 1,
      visual: null,
    },
    format: "multipleChoice",
    skillId,
    stage: "youngTeens",
  });

  return id;
}

function paperOf(assignmentId: string) {
  return ready(askSchool(seeTestPaper, { assignmentId }));
}

function pileOf(assignmentId: string) {
  return ready(askSchool(seePile, { assignmentId }));
}

/** A school whose 6A can be given a test of three questions on one skill, with its principal signed in. */
export async function makeTestSchool({
  more = [],
  staff = [],
}: { more?: readonly Name[]; staff?: readonly SeededAdult[] } = {}) {
  const school = await makeOneSchool({
    classes: [
      { grade: "6", name: "6A", students: [ANA, BO, CY, ...more], subjects: ["math"] },
      { grade: "6", name: "6B", students: [DEE], subjects: ["math"] },
    ],
    // Students sign in only where two people are named to answer them.
    staff: [{ name: ["Carl", "Yoon"], role: "counselor" }, ...staff],
  });

  const { id: skillId } = await skillFixture();

  const itemIds = await Promise.all(
    CHOICES.slice(1).map((_, right) => makeBankItem({ right, skillId })),
  );

  const draft = async (changes: readonly TestChange[] = [], isFirst = false) => {
    const { assignmentId } = await ready(
      changeSchool(draftTest, {
        asks: itemIds.map((itemId) => ({ itemId })),
        classSubjectId: school.subjectId("6A", "math"),
        isFirst,
        title: "Things that roll",
      }),
    );

    for (const change of changes) {
      // oxlint-disable-next-line no-await-in-loop -- One change after another, as a teacher makes them.
      await ready(changeSchool(changeTest, { assignmentId, change }));
    }

    return assignmentId;
  };

  return {
    ...school,
    /** Runs signed in as a student, and signs the principal back in. */
    asStudent: async <T>(name: Name, act: () => Promise<T>): Promise<T> => {
      await signInWithSchoolSession({ personId: school.personId(name), schoolId: school.schoolId });

      const result = await act();
      await school.signIn();
      return result;
    },
    draft,
    /** The sheet with their name on it as a phone sends it, with the right bubble filled on every row but the ones named. */
    fill: async (assignmentId: string, name: Name, { wrong = [] }: { wrong?: number[] } = {}) => {
      const { layouts, seenBy, sheets } = await pileOf(assignmentId);
      const enrollmentId = school.enrollmentId(name);
      const { sheets: printed } = await paperOf(assignmentId);
      const own = printed.find((one) => one.enrollmentId === enrollmentId);
      const sheet = sheets.find(({ number }) => number === own?.number);
      const rows = layouts[sheet?.variant ?? ""] ?? [];

      return {
        answers: rows.map(({ choices, questionId, right }, index) => ({
          choice: wrong.includes(index) ? ((right ?? 0) + 1) % choices : right,
          id: randomUUID(),
          questionId,
        })),
        assignmentId,
        at: new Date().toISOString(),
        by: seenBy,
        enrollmentId,
        sheet: sheet?.number ?? 0,
      };
    },
    give: async (changes: readonly TestChange[] = [], isFirst = false) => {
      const assignmentId = await draft(changes, isFirst);
      await ready(changeSchool(giveTest, { assignmentId, when: null }));
      return assignmentId;
    },
    itemIds,
    paperOf,
    pileOf,
    scoreOf: async (assignmentId: string, name: Name) => {
      const { students } = await ready(askSchool(seeTest, { assignmentId }));
      return students.find(({ personId }) => personId === school.personId(name))?.score;
    },
    skillId,
  };
}

export type TestSchool = Awaited<ReturnType<typeof makeTestSchool>>;
