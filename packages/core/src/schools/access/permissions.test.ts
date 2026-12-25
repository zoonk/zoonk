import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { CAPABILITY_CASES, type CapabilityCase } from "../_test-utils/capability-cases";
import { findOutsider } from "../_test-utils/find-outsider";
import { addOwnWork } from "../_test-utils/own-work";
import {
  LIFE_FOR_EVERY_CHILD,
  PERSONAS,
  type Persona,
  type SchoolWorld,
  type WorldPlace,
  makeSchoolWorld,
} from "../_test-utils/school-world";
import { signOutOfSchool } from "../_test-utils/sign-in";
import { SCHOOL_CAPABILITIES } from "../capabilities";
import { type SchoolCapability } from "./define-school-capability";
import { runByLink } from "./run-by-link";
import { runSchoolCapability } from "./run-school-capability";

const FORGED: WorldPlace = {
  classId: randomUUID(),
  classSubjectId: randomUUID(),
  enrollmentId: randomUUID(),
  given: {
    assignmentId: randomUUID(),
    courseId: randomUUID(),
    lessonId: randomUUID(),
    nextLessonId: randomUUID(),
    stepId: randomUUID(),
    workId: randomUUID(),
  },
  ownItemId: randomUUID(),
  ownLessonId: randomUUID(),
  personId: randomUUID(),
  schoolId: randomUUID(),
  sessionId: randomUUID(),
  yearId: randomUUID(),
};

/**
 * Whose answer isn't "not found". Anything else, a refusal included, says it's there. Nobody's answer may
 * name a child they have nothing to do with.
 */
async function whoGetsIn({
  capability,
  place,
  test,
  world,
}: {
  capability: SchoolCapability;
  place: WorldPlace;
  test: CapabilityCase;
  world: SchoolWorld;
}): Promise<Persona[]> {
  const ask = (persona: Persona) =>
    world.as(persona, async () => {
      const sent = test.input(place, world);

      const outcome =
        persona === "linkHolder"
          ? await runByLink({ capability, link: world.link, sent })
          : await runSchoolCapability({ capability, sent });

      const data = outcome.status === "ready" ? outcome.data : null;
      const shown = test.shows?.(place);
      const isInside = !shown || data === null || JSON.stringify(data).includes(shown);

      return {
        outsider: findOutsider({ data, persona, world }),
        persona,
        status: isInside ? outcome.status : "notFound",
      };
    });

  // A change that's put back has one person try it at a time.
  const answers = test.undo
    ? await PERSONAS.reduce<Promise<Awaited<ReturnType<typeof ask>>[]>>(
        async (earlier, persona) => {
          const done = await earlier;
          const answer = await ask(persona);

          await test.undo?.(world);

          return [...done, answer];
        },
        Promise.resolve([]),
      )
    : await Promise.all(PERSONAS.map((persona) => ask(persona)));

  // A refusal is an answer too: only someone who got in hears it.
  const known = new Set(["notFound", "ready", "refused"]);
  const wrong = answers.filter(({ status }) => !known.has(status));

  expect(wrong).toStrictEqual([]);
  expect(answers.filter(({ outsider }) => outsider !== null)).toStrictEqual([]);

  return answers.filter(({ status }) => status !== "notFound").map(({ persona }) => persona);
}

describe("who can do what in a school", () => {
  let world: SchoolWorld;

  beforeAll(async () => {
    world = await makeSchoolWorld({ life: LIFE_FOR_EVERY_CHILD });

    const { home, homeElsewhere, practice, sibling, staffId, stranger } = world;
    const teacherId = staffId("mathTeacher");

    // In every school, as if the same person had been there: an id alone opens nothing.
    await Promise.all(
      [home, homeElsewhere, practice, sibling, stranger].map((place) =>
        addOwnWork(place, { teacherId }),
      ),
    );
  });

  it("has one name and one case for each capability", () => {
    const names = SCHOOL_CAPABILITIES.map(({ name }) => name);

    expect(new Set(names).size).toBe(names.length);
    expect(Object.keys(CAPABILITY_CASES).toSorted()).toStrictEqual(names.toSorted());
  });

  describe.each(SCHOOL_CAPABILITIES.map((capability) => ({ capability, name: capability.name })))(
    "$name",
    ({ capability, name }) => {
      const test = CAPABILITY_CASES[name];

      if (!test) {
        throw new Error(`${name} has no case in capability-cases.ts`);
      }

      it("is open to its own people and nobody else", async () => {
        const place = world.home;

        await expect(whoGetsIn({ capability, place, test, world })).resolves.toStrictEqual(
          PERSONAS.filter((persona) => test.can.includes(persona)),
        );
      });

      it("reaches another class or child only for those who have the whole school", async () => {
        const place = world.homeElsewhere;

        await expect(whoGetsIn({ capability, place, test, world })).resolves.toStrictEqual(
          PERSONAS.filter((persona) => test.canElsewhere.includes(persona)),
        );
      });

      it("reaches the town's other school only for the town's own office", async () => {
        const place = world.sibling;

        await expect(whoGetsIn({ capability, place, test, world })).resolves.toStrictEqual(
          PERSONAS.filter((persona) => persona === "townOffice" && test.can.includes(persona)),
        );
      });

      it.each(["stranger", "practice"] as const)("never reaches a %s school", async (kind) => {
        const place = world[kind];

        await expect(whoGetsIn({ capability, place, test, world })).resolves.toStrictEqual([]);
      });

      it("answers an invented id as it answers another school's", async () => {
        await expect(whoGetsIn({ capability, place: FORGED, test, world })).resolves.toStrictEqual(
          [],
        );
      });

      it("asks someone signed out to sign in", async () => {
        signOutOfSchool();

        await expect(
          runSchoolCapability({ capability, sent: test.input(world.home, world) }),
        ).resolves.toStrictEqual({ status: "signedOut" });
      });
    },
  );
});
