import { type CourseLevel, type Skill, db, foundRow, matching, tables } from "@zoonk/db";
import { attemptFixture } from "@zoonk/testing/fixtures/learner";
import { listeningBlueprintFixture } from "@zoonk/testing/fixtures/listening";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { holdPlanLock, waitForBlockedStatement } from "../_test-utils/learner-lock";
import { mockSession } from "../_test-utils/mock-session";
import { placementItemBank } from "../learner/_test-utils/placement-tap-items";
import { loadClaimEvents } from "../learner/_utils/load-skill-claims";
import { markPlansChanged } from "../learner/_utils/mark-learner-changed";
import { readSkillClaims } from "../learner/_utils/skill-claims";
import { finishGoalPlacement } from "../learner/placement/finish-goal-placement";
import { type OwnLevel } from "../learner/placement/placement-steps";
import { planLibraryFixture, unplannedGoalFixture } from "./_test-utils/plan-library";
import { createGoalPath } from "./create-goal-plan";
import { parsePlanSettings } from "./path/plan-state";
import { refreshGoalPath } from "./refresh-goal-path";

/** Builds the plan while another write of the learner's changes its inputs after it read them. */
async function buildAsInputsChange({
  build,
  planId,
}: {
  build: () => Promise<unknown>;
  planId: string;
}) {
  const writer = holdPlanLock({
    beforeCommit: (tx) => markPlansChanged(tx, { planIds: [planId] }),
    planId,
  });

  const pid = await writer.pid;
  const building = build();

  try {
    await waitForBlockedStatement(pid, /FOR UPDATE/u);
  } finally {
    writer.release();
    await writer.done;
  }

  await building;
}

async function settledLearner(
  details: { knownSubjects?: string[]; level: OwnLevel | null },
  { inputsChange = false } = {},
) {
  const user = await userFixture();

  const [library, blueprint] = await Promise.all([
    planLibraryFixture({
      rounds: ["Basics", "Deeper"],
      skills: [
        { area: "Listening", lessons: 2, round: 0 },
        { area: "Listening", lessons: 2, round: 0 },
        { area: "Listening", builds: 0, lessons: 2, round: 1 },
        { area: "Listening", builds: 1, lessons: 2, round: 1 },
        { area: "Reading", lessons: 2, round: 0 },
        { area: "Reading", builds: 4, lessons: 2, round: 1 },
      ],
    }),
    listeningBlueprintFixture({ language: "en", name: `IELTS ${crypto.randomUUID()}` }),
  ]);

  const { goal, plan } = await unplannedGoalFixture({
    details,
    examBlueprintId: blueprint.id,
    kind: "exam",
    language: "en",
    settings: { startDate: "2026-10-12" },
    targetLanguage: "en",
    timezone: "UTC",
    userId: user.id,
  });

  mockSession(user.id);

  const build = () => createGoalPath({ goalId: goal.id, graph: library.graph });

  await (inputsChange ? buildAsInputsChange({ build, planId: plan.id }) : build());
  await refreshGoalPath({ goalId: goal.id });

  const saved = foundRow(await db.query.plans.findFirst({ where: { id: plan.id } }));

  const todo = (skill: Skill | undefined) =>
    db.$count(
      tables.planItems,
      matching.planItems({
        kind: "lesson",
        planId: plan.id,
        skillId: foundRow(skill).id,
        status: "todo",
      }),
    );

  return { goal, settings: parsePlanSettings(saved.settings), skills: library.skills, todo, user };
}

describe("a language exam's listening basics at the learner's own level", () => {
  it("are still inferred when another write changes the plan's inputs as it's built", async () => {
    const { settings } = await settledLearner({ level: "intermediate" }, { inputsChange: true });

    expect(settings.pastBasicsAreas).toStrictEqual(["Listening"]);
  });

  it("start past the basics for a learner who studied the language before, still to confirm", async () => {
    const { goal, settings, skills, todo, user } = await settledLearner({ level: "intermediate" });
    const [sounds, exchanges, details, gist, words] = skills;

    expect(settings.pastBasicsAreas).toStrictEqual(["Listening"]);

    await expect(Promise.all([todo(sounds), todo(exchanges)])).resolves.toStrictEqual([0, 0]);

    await expect(Promise.all([todo(details), todo(gist), todo(words)])).resolves.toStrictEqual([
      2, 2, 2,
    ]);

    const basics = [sounds?.id ?? "", exchanges?.id ?? ""];

    const events = await loadClaimEvents({ goalId: goal.id, skillIds: basics, userId: user.id });

    expect([...readSkillClaims(events)].filter(([, claim]) => claim === "toConfirm")).toStrictEqual(
      basics.map((skillId) => [skillId, "toConfirm"]),
    );
  });

  it("start past the basics when the learner says they know Listening well", async () => {
    const { settings, skills, todo } = await settledLearner({
      knownSubjects: ["Listening"],
      level: null,
    });

    const [sounds, exchanges] = skills;

    expect(settings.pastBasicsAreas).toStrictEqual(["Listening"]);
    await expect(Promise.all([todo(sounds), todo(exchanges)])).resolves.toStrictEqual([0, 0]);
  });

  it("stay for a learner who knows only Reading well", async () => {
    const { settings } = await settledLearner({ knownSubjects: ["Reading"], level: null });

    expect(settings.pastBasicsAreas).toStrictEqual([]);
  });

  it("stay for a learner who knows a little", async () => {
    const { settings, skills, todo } = await settledLearner({ level: "basic" });
    const [sounds, exchanges] = skills;

    expect(settings.pastBasicsAreas).toStrictEqual([]);
    await expect(Promise.all([todo(sounds), todo(exchanges)])).resolves.toStrictEqual([2, 2]);
  });
});

async function placedLearner({
  listeningLevel,
  readingRight,
}: {
  listeningLevel: CourseLevel;
  readingRight: [boolean, boolean];
}) {
  const user = await userFixture();

  const [library, blueprint] = await Promise.all([
    planLibraryFixture({
      rounds: ["Basics", "Deeper"],
      skills: [
        { area: "Listening", lessons: 2, level: listeningLevel, round: 0 },
        { area: "Listening", lessons: 2, level: listeningLevel, round: 0 },
        { area: "Listening", builds: 0, lessons: 2, level: "intermediate", round: 1 },
        { area: "Listening", builds: 1, lessons: 2, level: "intermediate", round: 1 },
        { area: "Reading", lessons: 2, level: "beginner", round: 0 },
        { area: "Reading", lessons: 2, level: "beginner", round: 0 },
        { area: "Reading", builds: 4, lessons: 2, level: "intermediate", round: 1 },
        { area: "Reading", builds: 5, lessons: 2, level: "intermediate", round: 1 },
      ],
    }),
    listeningBlueprintFixture({ name: `DELE ${crypto.randomUUID()}` }),
  ]);

  const { goal, plan } = await unplannedGoalFixture({
    details: { level: null },
    examBlueprintId: blueprint.id,
    kind: "exam",
    language: "pt",
    settings: { startDate: "2026-10-12" },
    targetLanguage: "es",
    timezone: "UTC",
    userId: user.id,
  });

  mockSession(user.id);
  await createGoalPath({ goalId: goal.id, graph: library.graph });

  const reading = library.skills.slice(4, 6);

  const banks = await placementItemBank(reading.map((skill) => skill.id));

  await Promise.all(
    banks.flatMap((bank, index) =>
      bank.map(({ answer, item }) =>
        attemptFixture({
          answer: readingRight[index] ? answer : { dontKnow: true },
          isCorrect: readingRight[index] ?? false,
          itemId: item.id,
          skillId: item.skillId,
          userId: user.id,
        }),
      ),
    ),
  );

  const finished = await finishGoalPlacement({ goalId: goal.id, input: {} });
  await refreshGoalPath({ goalId: goal.id });

  const saved = foundRow(await db.query.plans.findFirst({ where: { id: plan.id } }));

  const todo = (skill: Skill | undefined) =>
    db.$count(
      tables.planItems,
      matching.planItems({
        kind: "lesson",
        planId: plan.id,
        skillId: foundRow(skill).id,
        status: "todo",
      }),
    );

  return { finished, settings: parsePlanSettings(saved.settings), skills: library.skills, todo };
}

describe("a language exam's listening basics after placement's text questions", () => {
  it("keeps listening lessons even when placement confirms every reading topic of their band", async () => {
    const { finished, settings, skills, todo } = await placedLearner({
      listeningLevel: "beginner",
      readingRight: [true, true],
    });

    expect(finished).toMatchObject({
      completion: {
        knownSkillIds: expect.arrayContaining(skills.slice(4, 6).map((skill) => skill.id)),
      },
      status: "ready",
    });

    expect(settings.pastBasicsAreas).toStrictEqual([]);

    await expect(
      Promise.all(skills.slice(0, 4).map((skill) => todo(skill))),
    ).resolves.toStrictEqual([2, 2, 2, 2]);
  });

  it("stay when placement missed as many of the band's text basics as it confirmed", async () => {
    const { settings, skills, todo } = await placedLearner({
      listeningLevel: "beginner",
      readingRight: [true, false],
    });

    const [sounds, talks] = skills;

    expect(settings.pastBasicsAreas).toStrictEqual([]);
    await expect(Promise.all([todo(sounds), todo(talks)])).resolves.toStrictEqual([2, 2]);
  });
});
