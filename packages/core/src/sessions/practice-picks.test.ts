import {
  choiceItemContent,
  itemFixture,
  itemSetFixture,
  skillFixture,
} from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { getPracticePicks } from "../library/exams/practice-picks";
import { loadLibraryPractice } from "./_test-utils/library-practice";

const NOW = new Date("2026-11-28T12:00:00Z");
const citation = { passage: "…", sourceId: "notice" };
const LEARN_GOAL = { details: null, kind: "learn" as const };

async function bankFixture() {
  const [user, skill] = await Promise.all([userFixture(), skillFixture()]);

  const [onePick, selectAll, chooseTwo] = await Promise.all([
    itemFixture({ skillId: skill.id }),
    itemFixture({ content: { ...choiceItemContent(), select: "all" }, skillId: skill.id }),
    itemFixture({ content: { ...choiceItemContent(), select: 2 }, skillId: skill.id }),
  ]);

  return { chooseTwo, onePick, selectAll, skill, user };
}

describe("practice picks", () => {
  it("never asks a learner to pick several options outside an exam that asks it", async () => {
    const { onePick, skill, user } = await bankFixture();

    const practice = await loadLibraryPractice({
      includeUnstudied: true,
      maxMinutes: 30,
      now: NOW,
      picks: getPracticePicks({ goal: LEARN_GOAL, structure: null }),
      skillIds: [skill.id],
      userId: user.id,
    });

    expect(practice.map((item) => item.itemId)).toStrictEqual([onePick.id]);
  });

  it("practices an exam's own select-all questions, but not a pick count it never asks", async () => {
    const { onePick, selectAll, skill, user } = await bankFixture();

    const structure = {
      formats: [
        { citation, description: "One correct", kind: "multipleChoice" as const, options: 4 },
        {
          citation,
          description: "Select all that apply",
          kind: "multipleChoice" as const,
          options: 6,
          select: "all" as const,
        },
      ],
      pastOptions: null,
    };

    const practice = await loadLibraryPractice({
      includeUnstudied: true,
      maxMinutes: 30,
      now: NOW,
      picks: getPracticePicks({ goal: { details: null, kind: "exam" }, structure }),
      skillIds: [skill.id],
      userId: user.id,
    });

    expect(new Set(practice.map((item) => item.itemId))).toStrictEqual(
      new Set([onePick.id, selectAll.id]),
    );
  });

  it("leaves out a whole passage when one of its questions asks for several picks", async () => {
    const [user, skill, set] = await Promise.all([userFixture(), skillFixture(), itemSetFixture()]);

    const [onePick] = await Promise.all([
      itemFixture({ skillId: skill.id }),
      itemFixture({ setId: set.id, setPosition: 0, skillId: skill.id }),
      itemFixture({
        content: { ...choiceItemContent(), select: 2 },
        setId: set.id,
        setPosition: 1,
        skillId: skill.id,
      }),
    ]);

    const practice = await loadLibraryPractice({
      includeUnstudied: true,
      maxMinutes: 30,
      now: NOW,
      picks: getPracticePicks({ goal: LEARN_GOAL, structure: null }),
      skillIds: [skill.id],
      userId: user.id,
    });

    expect(practice.map((item) => item.itemId)).toStrictEqual([onePick.id]);
  });
});
