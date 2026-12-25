import { type Attempt } from "@zoonk/db";
import { attemptFixture } from "@zoonk/testing/fixtures/learner";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { readSkillMistakeSignals } from "./read-skill-mistake-signals";

const NOW = new Date("2026-11-26T18:00:00Z");
const WINDOW_START = new Date("2026-10-29T18:00:00Z");

async function setup() {
  const [user, skill] = await Promise.all([userFixture(), skillFixture()]);

  const answer = (answeredAt: Date, attrs: Pick<Attempt, "cause" | "evidence" | "isCorrect">) =>
    attemptFixture({ ...attrs, answeredAt, skillId: skill.id, userId: user.id });

  const signal = async () => {
    const signals = await readSkillMistakeSignals({
      now: NOW,
      skillIds: [skill.id],
      userId: user.id,
    });

    return signals.get(skill.id);
  };

  return { answer, signal };
}

describe(readSkillMistakeSignals, () => {
  it("counts no guess and nothing older than 28 days as a miss", async () => {
    const { answer, signal } = await setup();
    const gap = { cause: "gap", evidence: "independent", isCorrect: false } as const;

    const [counted] = await Promise.all([
      answer(WINDOW_START, gap),
      answer(new Date("2026-10-28T18:00:00Z"), gap),
      answer(new Date("2026-11-25T12:00:00Z"), { ...gap, cause: "guess" }),
    ]);

    await expect(signal()).resolves.toMatchObject({ latestMiss: { id: counted.id }, stuck: false });
  });

  it("keeps a skill stuck when its only later right answers had help", async () => {
    const { answer, signal } = await setup();
    const right = { cause: null, isCorrect: true } as const;
    const miss = { evidence: "independent", isCorrect: false } as const;

    await Promise.all([
      answer(new Date("2026-11-20T12:00:00Z"), { ...miss, cause: "gap" }),
      answer(new Date("2026-11-22T12:00:00Z"), { ...miss, cause: "trap" }),
      answer(new Date("2026-11-24T12:00:00Z"), { ...right, evidence: "replay" }),
      answer(new Date("2026-11-25T12:00:00Z"), { ...right, evidence: "guided" }),
    ]);

    await expect(signal()).resolves.toMatchObject({ stuck: true });
  });
});
