import { eq, tables } from "@zoonk/db";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { parseIsoDay } from "@zoonk/utils/calendar-day";
import { describe, expect, it, vi } from "vitest";
import { addAnswers } from "../_test-utils/add-answers";
import { followCurriculum, makeCurriculum } from "../_test-utils/followed-items";
import { makeOneSchool } from "../_test-utils/one-school";
import { signInToSchool } from "../_test-utils/sign-in";
import { writePlan } from "../_test-utils/written-item";
import { askSchool } from "../access/run-school-capability";
import { changeSharedLibrary } from "../access/shared-library";
import { seeHomeNeeds } from "../families/see-home-needs";
import { translateSchoolMessage } from "../messages/_test-utils/fake-translator";
import { claimOwedContent } from "./claim-owed-content";
import { getHomeIdea } from "./home-idea";
import { translateHomeIdea } from "./translate-home-idea";

vi.mock(
  "@zoonk/ai/tasks/schools/translate-school-message",
  () => import("../messages/_test-utils/fake-translator"),
);

const AVA = ["Ava", "Moss"] as const;
const BEN = ["Ben", "Moss"] as const;
const NOW = new Date("2026-09-14T03:00:00Z");
const IDEA = { ask: "Which piece is bigger?", do: "Cut one bread roll in 2 and another in 4." };

/** A mother who reads Spanish, and a father who may not see how the children are doing. */
async function makeFamily() {
  const [mother, father] = await Promise.all([
    userFixture({ name: "Maya Moss" }),
    userFixture({ name: "Frank Moss" }),
  ]);

  const { curriculum, itemIds } = await makeCurriculum({ items: 2 });
  const [itemId = ""] = itemIds;

  const [{ id: skillId }, planId] = await Promise.all([
    skillFixture(),
    writePlan({ content: { atHome: IDEA }, itemId }),
  ]);

  await changeSharedLibrary((db) =>
    db.insert(tables.curriculumItemSkills).values({ itemId, linkedBy: "test", share: 1, skillId }),
  );

  const toChildren = (maySee: boolean) => [AVA, BEN].map((name) => ({ maySee, name }));

  const school = await makeOneSchool({
    classes: [{ grade: "6", name: "6A", students: [AVA, BEN], subjects: ["math"] }],
    families: [
      {
        children: toChildren(true),
        email: mother.email,
        name: ["Maya", "Moss"],
        relation: "mother",
      },
      {
        children: toChildren(false),
        email: father.email,
        name: ["Frank", "Moss"],
        relation: "father",
      },
    ],
  });

  const classSubjectId = await followCurriculum(school, { curriculum });

  await school.within(async (db) => {
    await db
      .update(tables.schoolPeople)
      .set({ languages: ["es"] })
      .where(eq(tables.schoolPeople.id, school.personId(["Maya", "Moss"])));

    await db.update(tables.contacts).set({ language: "es" });

    const classId = school.classId("6A");

    // Ava tried it and needs a hand with it. Ben knows it.
    for (const [name, answers] of [
      [AVA, "WW"],
      [BEN, "RR"],
    ] as const) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      await addAnswers(db, {
        answers,
        classId,
        classSubjectId,
        enrollmentId: school.enrollmentId(name),
        personId: school.personId(name),
        skillId,
      });
    }

    await db
      .insert(tables.classSessions)
      .values({
        classSubjectId,
        day: parseIsoDay("2026-09-14"),
        itemIds: [itemId],
        state: "taught",
      });
  });

  const readIdea = async (child: typeof AVA | typeof BEN) => {
    const needs = await askSchool(seeHomeNeeds, { personId: school.personId(child) });

    if (needs.status !== "ready" || !needs.data) {
      return needs.status;
    }

    const { age: _age, ...asked } = needs.data;
    return getHomeIdea({ ...asked, stage: "youngTeens" });
  };

  return { classSubjectId, father, mother, planId, readIdea, school };
}

describe("something to do at home", () => {
  it("reaches a parent about what their child needs next, in the language they read", async () => {
    const { classSubjectId, mother, planId, readIdea, school } = await makeFamily();
    await signInToSchool(mother);

    await expect(readIdea(AVA)).resolves.toStrictEqual({ ...IDEA, language: "en" });

    // What nobody would send home is never shown: she goes on reading the one that was checked.
    translateSchoolMessage.mockResolvedValueOnce({
      data: { options: ["¿Qué ves?"], words: "Visita https://example.org/" },
    });

    await translateHomeIdea({ from: "en", idea: IDEA, planId, to: "es" });

    await expect(readIdea(AVA)).resolves.toStrictEqual({ ...IDEA, language: "en" });

    const look = () =>
      claimOwedContent({
        now: NOW,
        owed: [{ kind: "writeCourse", rowId: classSubjectId, schoolId: school.schoolId, tries: 1 }],
      });

    // And nobody pays for that try again.
    await expect(look()).resolves.toMatchObject({ home: [] });

    await changeSharedLibrary((db) =>
      db
        .update(tables.teachingPlans)
        .set({ atHomeIn: {} })
        .where(eq(tables.teachingPlans.id, planId)),
    );

    translateSchoolMessage.mockImplementation(async ({ options, words }) => ({
      data: { options: options.map((ask) => `¿${ask}`), words: `Corten: ${words}` },
    }));

    // Two sweeps at the same second, and one of them has it.
    const looks = await Promise.all([look(), look()]);
    const home = looks.flatMap((one) => one.home);

    expect(home).toStrictEqual([{ from: "en", idea: IDEA, planId, to: "es" }]);

    await Promise.all(home.map((translation) => translateHomeIdea(translation)));

    // It's kept for every family after, so nobody asks for it again.
    await expect(look()).resolves.toMatchObject({ home: [] });

    await expect(readIdea(AVA)).resolves.toStrictEqual({
      ask: `¿${IDEA.ask}`,
      do: `Corten: ${IDEA.do}`,
      language: "es",
    });

    // A model hears the idea and nothing about anybody.
    expect(JSON.stringify(translateSchoolMessage.mock.calls)).not.toMatch(/Ava|Moss/u);
  });

  it("says nothing about a child who needs nothing, or to who may not see how they're doing", async () => {
    const { father, mother, readIdea } = await makeFamily();
    await signInToSchool(mother);

    await expect(readIdea(BEN)).resolves.toBeNull();

    await signInToSchool(father);

    await expect(readIdea(AVA)).resolves.toBe("notFound");
  });
});
