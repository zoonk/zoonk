import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { makeOneSchool } from "../_test-utils/one-school";
import { type OneSchool } from "../_test-utils/term-marks";
import { openSchoolRecord } from "../access/run-school-capability";
import { seeAbsenceNotice } from "./absence-notice";

const ANA = ["Ana", "Prado"] as const;

describe("the letter about a student who missed too much", () => {
  let school: OneSchool;

  beforeAll(async () => {
    school = await makeOneSchool({
      classes: [{ grade: "6", name: "6A", students: [ANA], subjects: ["math"] }],
      place: "BR",
      staff: [],
      timeZone: "America/Sao_Paulo",
    });
  });

  beforeEach(() => school.signIn());

  it("tells only what was done about absences this year", async () => {
    const now = new Date();
    const personId = school.personId(ANA);
    const talk = { createdAt: now, personId, seen: [] };

    await school.within((db) =>
      db.concern.createMany({
        data: [
          { ...talk, nextStep: "Only planned", why: "awayOften" },
          { ...talk, lookAgainOn: now, nextStep: "About their marks", why: "marksFell" },
          { ...talk, lookAgainOn: now, nextStep: "What somebody said", why: "teamTalk" },
          {
            ...talk,
            lookAgainOn: now,
            nextStep: "Met the family",
            seen: [{ is: "tried", step: "Called home" }],
            why: "nearMinimum",
          },
          {
            ...talk,
            closedAt: now,
            createdAt: new Date("2025-06-02"),
            helped: true,
            nextStep: "Last year",
            why: "nearMinimum",
          },
        ],
      }),
    );

    await expect(openSchoolRecord(seeAbsenceNotice, { personId })).resolves.toMatchObject({
      data: { done: { steps: ["Called home", "Met the family"] } },
      status: "ready",
    });
  });
});
