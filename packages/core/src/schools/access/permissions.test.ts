import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { CAPABILITY_CASES, type CapabilityCase } from "../_test-utils/capability-cases";
import {
  PERSONAS,
  type Persona,
  type SchoolWorld,
  type WorldPlace,
  makeSchoolWorld,
  signOutOfSchool,
} from "../_test-utils/school-world";
import { SCHOOL_CAPABILITIES } from "../capabilities";
import { type SchoolCapability } from "./define-school-capability";
import { runSchoolCapability } from "./run-school-capability";
import { recordSecondStep } from "./second-step";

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
  personId: randomUUID(),
  schoolId: randomUUID(),
};

/** Whose answer isn't "not found". Anything else, a refusal included, says it's there. */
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
  const answers: { persona: Persona; status: string }[] = [];

  // Signing in is one mocked session for the whole file, so each person takes a turn.
  for (const persona of PERSONAS) {
    // oxlint-disable-next-line no-await-in-loop -- One person is signed in at a time.
    const sessionId = await world.signIn(persona);

    if (persona !== "student") {
      // oxlint-disable-next-line no-await-in-loop -- The same person's second step.
      await recordSecondStep({ sessionId, userId: world.accounts[persona].id });
    }

    // oxlint-disable-next-line no-await-in-loop -- The same person's try.
    const { status } = await runSchoolCapability({ capability, sent: test.input(place) });
    answers.push({ persona, status });
  }

  const wrong = answers.filter(({ status }) => status !== "ready" && status !== "notFound");

  expect(wrong).toStrictEqual([]);

  return answers.filter(({ status }) => status === "ready").map(({ persona }) => persona);
}

describe("who can do what in a school", () => {
  let world: SchoolWorld;

  beforeAll(async () => {
    world = await makeSchoolWorld();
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
          runSchoolCapability({ capability, sent: test.input(world.home) }),
        ).resolves.toStrictEqual({ status: "signedOut" });
      });
    },
  );
});
