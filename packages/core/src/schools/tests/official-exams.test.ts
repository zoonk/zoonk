import { randomUUID } from "node:crypto";
import { forbidAi } from "@zoonk/testing/forbid-ai";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { makeOneSchool } from "../_test-utils/one-school";
import { ready } from "../_test-utils/test-school";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { answerSchoolQuery } from "../ask/ask-school-question";
import { loadOfficialCurricula } from "../curricula/official-curricula";
import { findInLibrary } from "../library/find-in-library";
import { getLibraryPage } from "../library/get-library";
import { listSkillCodes } from "../library/skill-codes";
import { writeExamQuestions } from "../seed/exam-questions";
import { getGiveMenu } from "../work/get-to-give";
import { changeTest, draftTest } from "./draft-test";
import { giveTest } from "./give-test";
import { makeTestDraft, swapTestQuestion } from "./make-test";
import { saveSheet } from "./save-sheet";
import { seePile } from "./see-pile";
import { seeStudentTest } from "./see-student-test";
import { seeTest } from "./see-test";

const EVA = ["Eva", "Prado"] as const;
const LEO = ["Leo", "Matos"] as const;

describe("a test made from an official exam", () => {
  let school: Awaited<ReturnType<typeof makeOneSchool>>;

  beforeAll(async () => {
    await loadOfficialCurricula({ release: null, source: "bncc" });
    await loadOfficialCurricula({ release: null, source: "saeb" });
    await writeExamQuestions();

    school = await makeOneSchool({
      classes: [
        { grade: "9", name: "9A", students: [EVA], subjects: ["math"] },
        { grade: "7", name: "7A", students: [["Rui", "Leal"]], subjects: ["math"] },
        { grade: "EM3", name: "3A", students: [LEO], subjects: ["math"] },
      ],
      place: "BR",
      timeZone: "America/Sao_Paulo",
    });
  });

  beforeEach(async () => {
    forbidAi();
    await school.signIn();
  });

  const examsOf = async (className: string) => {
    const menu = await ready(getGiveMenu({ classSubjectId: school.subjectId(className, "math") }));

    return menu.exams;
  };

  const draft = async (className: string, examKey: string) => {
    const { assignmentId } = await ready(
      makeTestDraft({
        classSubjectId: school.subjectId(className, "math"),
        examKey,
        isFirst: false,
        title: "Simulado",
      }),
    );

    return assignmentId;
  };

  it("offers each grade the exams it sits, with how much of them there is to ask", async () => {
    await expect(examsOf("9A")).resolves.toStrictEqual([
      { key: "saeb", minutes: 50, name: "Saeb", part: null, questions: 26, realQuestions: 26 },
    ]);

    await expect(examsOf("7A")).resolves.toStrictEqual([]);

    const [enem, ...others] = await examsOf("3A");

    expect(others).toStrictEqual([]);
    expect(enem).toMatchObject({ key: "enem", name: "ENEM", realQuestions: 45 });
    expect(enem?.questions).toBeGreaterThan(5);

    // At the real one's pace: 45 questions in 150 minutes.
    expect(enem?.minutes).toBe(Math.round(((enem?.questions ?? 0) * 150) / 45));
  });

  it("drafts ENEM with five choices, and swaps a question for another with five", async () => {
    const assignmentId = await draft("3A", "enem");
    const test = await ready(askSchool(seeTest, { assignmentId }));

    expect(test.exam).toMatchObject({ name: "ENEM", questions: 45 });

    expect(new Set(test.questions.map(({ choices }) => choices.length))).toStrictEqual(
      new Set([5]),
    );

    // One of a skill asked twice comes out, and takes the other's place when that's swapped.
    const [out, stays] =
      [...Map.groupBy(test.questions, ({ skillId }) => skillId).values()].find(
        (own) => own.length > 1,
      ) ?? [];

    await ready(
      changeSchool(changeTest, {
        assignmentId,
        change: { kind: "drop", questionId: out?.id ?? "" },
      }),
    );

    await ready(swapTestQuestion({ assignmentId, questionId: stays?.id ?? "" }));

    const after = await ready(askSchool(seeTest, { assignmentId }));

    expect(after.questions.map(({ itemId }) => itemId)).toContain(out?.itemId);

    expect(new Set(after.questions.map(({ choices }) => choices.length))).toStrictEqual(
      new Set([5]),
    );
  });

  it("drafts Saeb as it's sat, and reads its results by its own list or by the curriculum", async () => {
    const assignmentId = await draft("9A", "saeb");
    const drafted = await ready(askSchool(seeTest, { assignmentId }));

    expect(drafted.questions).toHaveLength(26);
    expect(drafted.minutes).toBe(50);
    expect(drafted.questions.every(({ choices }) => choices.length === 4)).toBe(true);

    await ready(changeSchool(giveTest, { assignmentId, when: null }));

    const { layouts, seenBy, sheets } = await ready(askSchool(seePile, { assignmentId }));
    const [sheet] = sheets;
    const percent = drafted.questions.find(({ text }) => text.includes("25% de desconto"));
    // Its topic in the curriculum is perimeter, area, volume and units, each a code of its own in the exam.
    const fence = drafted.questions.find(({ text }) => text.includes("metros de cerca"));
    const missed = new Set([percent?.id, fence?.id]);

    await ready(
      changeSchool(saveSheet, {
        answers: (layouts[sheet?.variant ?? ""] ?? []).map(({ choices, questionId, right }) => ({
          choice: missed.has(questionId) ? ((right ?? 0) + 1) % choices : right,
          id: randomUUID(),
          questionId,
        })),
        assignmentId,
        at: new Date().toISOString(),
        by: seenBy,
        enrollmentId: school.enrollmentId(EVA),
        sheet: sheet?.number ?? 0,
      }),
    );

    const { lists } = await ready(askSchool(seeTest, { assignmentId }));
    const [saeb, bncc] = lists;

    expect(lists.map(({ name }) => name)).toStrictEqual(["Saeb", null]);

    // One question, by the exam's code and by the curriculum's.
    expect(saeb?.rows.find(({ code }) => code === "D28")).toMatchObject({ of: 1, right: 0 });
    expect(bncc?.rows.find(({ code }) => code === "EF07MA02")).toMatchObject({ of: 1, right: 0 });

    // Missing the fence says something of perimeters, and nothing of areas, volumes or units.
    expect(saeb?.rows.filter(({ of, right }) => right < of).map(({ code }) => code)).toStrictEqual([
      "D12",
      "D28",
    ]);

    expect(saeb?.rows.reduce((sum, { of }) => sum + of, 0)).toBe(26);
    expect(bncc?.rows.reduce((sum, { of }) => sum + of, 0)).toBe(26);

    // Eva's own result says it too, and so does the whole school's, where only the curriculum is known.
    const own = await ready(
      askSchool(seeStudentTest, { assignmentId, enrollmentId: school.enrollmentId(EVA) }),
    );

    const row = own?.rows.find(({ questionId }) => questionId === percent?.id);

    expect(row?.codes.map(({ code }) => code)).toStrictEqual(["D28"]);

    const skillId = percent?.skillId ?? "";
    const followed = { framework: bncc?.framework ?? "", grades: ["9", "8", "7", "6", "5"] };
    const codes = await listSkillCodes({ followed, skillIds: [skillId] });

    expect(codes.get(skillId)).toMatchObject([{ code: "EF07MA02" }]);
  });

  it("names each skill of a class's first test by the curriculum's code", async () => {
    const { questions } = await ready(
      askSchool(seeTest, { assignmentId: await draft("9A", "saeb") }),
    );

    const { assignmentId } = await ready(
      changeSchool(draftTest, {
        asks: questions.slice(0, 6).flatMap(({ itemId }) => (itemId ? [{ itemId }] : [])),
        classSubjectId: school.subjectId("9A", "math"),
        isFirst: true,
        title: "O que a turma já sabe",
      }),
    );

    const { skills } = await ready(askSchool(seeTest, { assignmentId }));
    const codes = skills.flatMap((skill) => skill.codes.map(({ code }) => code));

    expect(skills.length).toBeGreaterThan(3);
    expect(codes.length).toBeGreaterThanOrEqual(skills.length);
    expect(codes.every((code) => /^EF0[1-9]MA\d\d$/u.test(code))).toBe(true);
  });

  it("finds an exam's code in the library, and opens the topics it asks about", async () => {
    const found = await ready(
      findInLibrary({ place: "BR", schoolId: school.schoolId, typed: "D16" }),
    );

    expect(found.map(({ code, gradeKey }) => `${code} ${gradeKey}`)).toStrictEqual(
      expect.arrayContaining(["D16 5", "D16 9", "D16 EM3"]),
    );

    expect(found.every(({ code }) => code === "D16")).toBe(true);

    const tens = found.find(({ gradeKey }) => gradeKey === "5");

    const page = await ready(getLibraryPage({ itemId: tens?.id ?? "", schoolId: school.schoolId }));

    expect(page).toMatchObject({
      asksAbout: [{ code: "EF04MA02", gradeKey: "4" }],
      item: { code: "D16", framework: "Saeb" },
      plan: null,
      wait: null,
    });

    // Asked whether its lesson plan is ready, it answers about what the exam asks, which is what gets planned.
    const asked = await ready(
      answerSchoolQuery({
        language: "pt",
        query: {
          by: "whole",
          classIds: [],
          gradeKeys: [],
          kind: "topic",
          point: null,
          subjectKeys: [],
          termKey: null,
          topic: "D16",
          when: null,
        },
        schoolId: school.schoolId,
      }),
    );

    const codes = asked.is === "topics" ? asked.items.map(({ code }) => code) : [];

    expect(codes.length).toBeGreaterThan(0);
    expect(codes).not.toContain("D16");
  });
});
