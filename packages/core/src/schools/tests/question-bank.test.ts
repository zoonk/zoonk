import { tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { forbidAi } from "@zoonk/testing/forbid-ai";
import { cacheTag } from "next/cache";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { followCurriculum, makeCurriculum } from "../_test-utils/followed-items";
import { toMathTeacher } from "../_test-utils/math-teacher";
import { signInToSchool } from "../_test-utils/sign-in";
import { ANA, type TestSchool, makeTestSchool, ready } from "../_test-utils/test-school";
import { askSchool } from "../access/run-school-capability";
import { changeSharedLibrary } from "../access/shared-library";
import { getQuestionShelf } from "../library/get-question-shelf";
import { seeToGive } from "../work/see-to-give";
import { addToClassTest, readTestBank } from "./make-test";
import { getItemQuestions, readItemQuestions } from "./question-bank";
import { seeTest } from "./see-test";

describe("the question bank", () => {
  let itemId: string;
  let otherItemId: string;
  let school: TestSchool;
  let teacher: Awaited<ReturnType<typeof userFixture>>;

  beforeEach(async () => {
    forbidAi();
    teacher = await userFixture({ name: "Grace Lin" });
    school = await makeTestSchool({ staff: [toMathTeacher(teacher.email)] });
    const { curriculum, itemIds } = await makeCurriculum({ items: 2 });
    [itemId = "", otherItemId = ""] = itemIds;
    await followCurriculum(school, { curriculum });

    await changeSharedLibrary((db) =>
      db
        .insert(tables.curriculumItemSkills)
        .values({ itemId, linkedBy: "test", share: 1, skillId: school.skillId })
        .returning(),
    );
  });

  it("lists the codes of the grade a teacher has, those with no questions yet too", async () => {
    await signInToSchool(teacher);

    const shelf = await ready(
      getQuestionShelf({
        grade: undefined,
        place: "US",
        schoolId: school.schoolId,
        subject: undefined,
      }),
    );

    expect(shelf).toMatchObject({
      gradeKey: "6",
      items: [
        { id: itemId, questions: 3 },
        { id: otherItemId, questions: 0 },
      ],
      subjectKey: "math",
    });
  });

  it("puts what a teacher picks in the test they're making, and starts one when there's none", async () => {
    const classSubjectId = school.subjectId("6A", "math");
    const at = { age: 11, askedFor: null, classSubjectId, itemId, schoolId: school.schoolId };
    const before = await ready(getItemQuestions(at));
    const [first, second] = before.bank.questions;

    expect(before.addsTo?.draft).toBeNull();
    expect(first?.choices.filter(({ isRight }) => isRight)).toHaveLength(1);

    const add = (question: typeof first) =>
      ready(addToClassTest({ classSubjectId, itemId: question?.itemId ?? "", title: "Math test" }));

    await add(first);
    await add(second);
    const { addsTo } = await ready(getItemQuestions(at));

    expect(addsTo?.draft).toMatchObject({
      itemIds: [first?.itemId, second?.itemId],
      title: "Math test",
    });

    const assignmentId = addsTo?.draft?.id ?? "";

    // Building the test itself, the same code offers only what isn't in it yet.
    const bank = await ready(readTestBank({ assignmentId, itemId }));

    expect(bank.questions.map((question) => question.itemId)).toStrictEqual([
      before.bank.questions[2]?.itemId,
    ]);

    await expect(ready(askSchool(seeTest, { assignmentId }))).resolves.toMatchObject({
      isGiven: false,
    });
  });

  it("keeps questions picked at the same moment in one test, each once", async () => {
    const classSubjectId = school.subjectId("6A", "math");
    const at = { age: 11, askedFor: null, classSubjectId, itemId, schoolId: school.schoolId };
    const { bank } = await ready(getItemQuestions(at));
    const [first = "", second = ""] = bank.questions.map((question) => question.itemId ?? "");

    await Promise.all(
      [first, second, first].map((picked) =>
        ready(addToClassTest({ classSubjectId, itemId: picked, title: "Math test" })),
      ),
    );

    const { addsTo } = await ready(getItemQuestions(at));
    const room = await ready(askSchool(seeToGive, { classSubjectId }));

    expect(addsTo?.draft?.itemIds.toSorted()).toStrictEqual([first, second].toSorted());
    expect(room?.testDrafts).toHaveLength(1);
  });

  it("never shows a student a question with its answer", async () => {
    const at = { age: 11, askedFor: null, itemId, schoolId: school.schoolId };

    await school.asStudent(ANA, async () => {
      await expect(readItemQuestions(at)).resolves.toStrictEqual({ status: "notFound" });

      await expect(getItemQuestions({ ...at, classSubjectId: null })).resolves.toStrictEqual({
        status: "notFound",
      });
    });
  });

  it("is read again by an action, which has nowhere to keep a page's read", async () => {
    await signInToSchool(teacher);

    // Next.js refuses a tag outside a cached read, and only a page's read has a school's.
    vi.mocked(cacheTag).mockImplementation((...tags) => {
      if (tags.some((tag) => tag.includes(school.schoolId))) {
        throw new Error("`cacheTag()` can only be called inside a `use cache` function.");
      }
    });

    try {
      await expect(
        readItemQuestions({ age: 11, askedFor: null, itemId, schoolId: school.schoolId }),
      ).resolves.toMatchObject({ data: { questions: [{}, {}, {}] }, status: "ready" });
    } finally {
      vi.mocked(cacheTag).mockReset();
    }
  });
});
