import { eq, foundRow, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { forbidAi } from "@zoonk/testing/forbid-ai";
import { beforeEach, describe, expect, it } from "vitest";
import { makeOneSchool } from "../_test-utils/one-school";
import { type Account, signInToSchool } from "../_test-utils/sign-in";
import { ANA, DEE, makeTestSchool, ready } from "../_test-utils/test-school";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { type SeededAdult } from "../seed/write-school";
import { changeTest } from "./draft-test";
import { giveTest } from "./give-test";
import { copyOwnTest } from "./make-test";
import { listOwnTests, seeTestToCopy } from "./own-tests";
import { seeTest } from "./see-test";
import { type TestChange } from "./test-change";

const GRACE = ["Grace", "Lin"] as const;
const OMAR = ["Omar", "Diaz"] as const;

function ask(text: string): TestChange {
  return {
    kind: "own",
    question: { kind: "choice", options: ["Two", "Three"], right: 1, text },
    skillId: null,
  };
}

const teaches = ({ email }: Account, name: SeededAdult["name"]): SeededAdult => ({
  email,
  name,
  place: { inClass: "6A", subject: "math" },
  role: "teacher",
});

const see = (assignmentId: string) => ready(askSchool(seeTest, { assignmentId }));
const give = (assignmentId: string) => ready(changeSchool(giveTest, { assignmentId, when: null }));
const listOwn = async () => (await ready(askSchool(listOwnTests, {}))).tests;

async function textsOf(assignmentId: string) {
  const { questions } = await see(assignmentId);
  return questions.map(({ text }) => text);
}

describe("a test somebody gave before", () => {
  beforeEach(forbidAi);

  it("is given to another class with its own questions, to change there and nowhere else", async () => {
    const school = await makeTestSchool();

    const first = await school.draft([
      ask("How many wheels has a tricycle?"),
      { kind: "versions", versions: 3 },
      { enrollmentId: school.enrollmentId(ANA), isLarge: true, isShort: false, kind: "fit" },
    ]);

    // Nobody has a draft yet, so it's no test of theirs to give again.
    await expect(listOwn()).resolves.toStrictEqual([]);

    await give(first);
    const classSubjectId = school.subjectId("6B", "math");
    const { assignmentId } = await ready(copyOwnTest({ assignmentId: first, classSubjectId }));
    const copy = await see(assignmentId);

    expect(copy).toMatchObject({ className: "6B", isGiven: false, versions: 3 });
    expect(copy.students).toMatchObject([{ fit: null, personId: school.personId(DEE) }]);
    await expect(textsOf(assignmentId)).resolves.toStrictEqual(await textsOf(first));

    await give(assignmentId);

    await expect(listOwn()).resolves.toMatchObject([
      { classes: [{ name: "6B" }, { name: "6A" }], questions: 4 },
    ]);

    const other = await ready(copyOwnTest({ assignmentId: first, classSubjectId }));
    const questionId = (await see(other.assignmentId)).questions[0]?.id ?? "";
    const change = { kind: "drop", questionId } as const;
    await ready(changeSchool(changeTest, { assignmentId: other.assignmentId, change }));

    await expect(textsOf(other.assignmentId)).resolves.toHaveLength(3);
    await expect(textsOf(first)).resolves.toHaveLength(4);
  });

  it("goes with its teacher to another school, and nobody else can read it", async () => {
    const [grace, omar] = [await userFixture(), await userFixture()];

    // Two teachers share a class at one school, and both work at another.
    const from = await makeTestSchool({ staff: [teaches(grace, GRACE), teaches(omar, OMAR)] });

    const to = await makeOneSchool({
      classes: [{ grade: "6", name: "6A", students: [["Ivy", "Sato"]], subjects: ["math"] }],
      name: "Harbor School",
      staff: [teaches(grace, GRACE), teaches(omar, OMAR)],
    });

    const classSubjectId = to.subjectId("6A", "math");

    await signInToSchool(omar);
    const assignmentId = await from.draft([ask("Omar’s question")]);
    await signInToSchool(grace);
    await ready(changeSchool(changeTest, { assignmentId, change: ask("Grace’s question") }));
    await give(assignmentId);

    const copy = await ready(copyOwnTest({ assignmentId, classSubjectId }));

    // What a colleague wrote stays at the school they wrote it for.
    await expect(textsOf(copy.assignmentId)).resolves.toStrictEqual([
      "Which one rolls?",
      "Which one rolls?",
      "Which one rolls?",
      "Grace’s question",
    ]);

    // Giving it to the same class again at that school doesn't make it hers either.
    const again = await ready(
      copyOwnTest({ assignmentId, classSubjectId: from.subjectId("6A", "math") }),
    );

    await expect(textsOf(again.assignmentId)).resolves.toHaveLength(5);

    await give(again.assignmentId);
    const later = await ready(copyOwnTest({ assignmentId: again.assignmentId, classSubjectId }));

    await expect(textsOf(later.assignmentId)).resolves.not.toContain("Omar’s question");

    const closed = async () => {
      await expect(listOwn()).resolves.toStrictEqual([]);

      await expect(ready(askSchool(seeTestToCopy, { assignmentId }))).resolves.toStrictEqual({
        test: null,
      });

      await expect(copyOwnTest({ assignmentId, classSubjectId })).resolves.toStrictEqual({
        status: "notFound",
      });
    };

    // He teaches that very class, and the principal leads the school.
    await signInToSchool(omar);
    await closed();
    await from.signIn();
    await closed();

    // Once she left that school, what she did there is the school's alone.
    await from.within((db) =>
      db
        .update(tables.schoolRoles)
        .set({ endsAt: new Date(Date.now() - 1000) })
        .where(eq(tables.schoolRoles.personId, from.personId(GRACE)))
        .returning()
        .then(foundRow),
    );

    await signInToSchool(grace);
    await closed();
  });
});
