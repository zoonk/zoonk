import { prisma } from "@zoonk/db";
import { attemptFixture } from "@zoonk/testing/fixtures/learner";
import { itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mergeSkills } from "../_test-utils/merge-skills";
import { readEssayContent } from "../exams/essays/_utils/essay-content";
import { writtenAnswerSchema } from "../exams/essays/writing-contract";
import { readSkillClaims } from "./_utils/skill-claims";
import { creditWrittenSkills, loadWritingEvidence, readWritingEvidence } from "./written-evidence";

const CRITERION = { id: "argument", name: "Argument", points: null };

async function samplesFixture() {
  const [skill, unrelated] = await Promise.all([skillFixture(), skillFixture()]);

  const makeItem = () =>
    itemFixture({
      content: {
        context: null,
        keyPoints: ["Choose and support a side"],
        question: "Make the argument.",
        rubric: [{ criterion: "Argument", description: "Make the argument", points: null }],
        sampleOutline: "Claim and support",
        writing: {
          aspects: [],
          assessedSkillIds: [skill.id],
          criteria: [CRITERION],
          grading: { criteria: [], language: null, rounding: null, zeroing: [] },
          keySource: "practiceKey",
          lines: 30,
          minimumWords: 30,
          points: null,
          taskKey: "argument",
          title: "Support the claim",
          unit: "answer",
        },
      },
      format: "essay",
      skillId: unrelated.id,
    });

  const [first, second, third] = await Promise.all([makeItem(), makeItem(), makeItem()]);

  function sample({
    block,
    day,
    rewrite = false,
    strong = true,
    zeroReason = null,
  }: {
    block: typeof first;
    day: number;
    rewrite?: boolean;
    strong?: boolean;
    zeroReason?: string | null;
  }) {
    const localDate = new Date(Date.UTC(2026, 10, day));

    return {
      answer: {
        conditions: {
          admissionId: crypto.randomUUID(),
          estimatedLines: 20,
          origin: "block",
          timed: false,
          version: rewrite ? ("rewrite" as const) : ("firstDraft" as const),
        },
        grade: {
          criteria: [
            {
              ...CRITERION,
              comment: "Feedback",
              level: strong ? ("strong" as const) : ("partial" as const),
              quote: null,
            },
          ],
          errors: [],
          ignoredFrom: null,
          kind: "levels",
          nextStep: null,
          progress: null,
          zeroReason,
        },
        text: "My argument",
      },
      answeredAt: localDate,
      id: crypto.randomUUID(),
      itemId: block.id,
      localDate,
      prompt: { assessedSkillIds: [skill.id] },
    };
  }

  return { first, sample, second, skill, third, wanted: new Set([skill.id, unrelated.id]) };
}

describe("written evidence", () => {
  it("keeps two independent strong drafts confirmed when their assessed skill is merged", async () => {
    const [{ first, second, sample, skill }, user, survivor] = await Promise.all([
      samplesFixture(),
      userFixture(),
      skillFixture(),
    ]);

    const attempts = await Promise.all(
      [first, second].map((block, index) => {
        const { answer, answeredAt, itemId } = sample({ block, day: 20 + index });
        const writing = readEssayContent(block)?.writing;

        if (!writing) {
          throw new Error("Missing writing prompt");
        }

        return attemptFixture({
          answer: { ...answer, examBlueprintId: null, itemId, writing: { ...writing, part: null } },
          answeredAt,
          itemId,
          userId: user.id,
        });
      }),
    );

    const claims = async (...ids: string[]) =>
      readSkillClaims(
        await loadWritingEvidence({
          examBlueprintId: null,
          skillIds: new Set(ids),
          tx: prisma,
          userId: user.id,
        }),
      );

    await expect(claims(skill.id)).resolves.toStrictEqual(new Map([[skill.id, "confirmed"]]));

    await mergeSkills({ duplicateId: skill.id, survivorId: survivor.id });

    await expect(claims(skill.id)).resolves.toStrictEqual(new Map([[skill.id, "confirmed"]]));
    await expect(claims(survivor.id)).resolves.toStrictEqual(new Map([[survivor.id, "confirmed"]]));

    const last = attempts.find((attempt) => attempt.itemId === second.id);

    if (!last) {
      throw new Error("Missing second draft");
    }

    const { conditions, grade } = writtenAnswerSchema.parse(last.answer);
    await creditWrittenSkills({ attemptId: last.id, conditions, grade, item: second, tx: prisma });

    await expect(
      prisma.learnerSkill.findMany({
        select: { skillId: true, state: true },
        where: { userId: user.id },
      }),
    ).resolves.toStrictEqual([{ skillId: survivor.id, state: "mastered" }]);

    await expect(claims(survivor.id, skill.id)).resolves.toStrictEqual(
      new Map([
        [survivor.id, "confirmed"],
        [skill.id, "confirmed"],
      ]),
    );
  });

  it("provisionally skips on a strong answer and confirms only a fresh independent later-day sample", async () => {
    const { first, sample, second, skill, third, wanted } = await samplesFixture();
    const initial = sample({ block: first, day: 20 });

    const ignored = [
      sample({ block: second, day: 20 }),
      sample({ block: first, day: 21 }),
      sample({ block: third, day: 21, rewrite: true }),
    ];

    const provisional = readWritingEvidence([initial, ...ignored], wanted);

    expect(readSkillClaims(provisional)).toStrictEqual(new Map([[skill.id, "toConfirm"]]));

    const confirm = sample({ block: third, day: 22 });

    expect(
      readSkillClaims(readWritingEvidence([initial, ...ignored, confirm], wanted)),
    ).toStrictEqual(new Map([[skill.id, "confirmed"]]));

    const reopen = sample({ block: third, day: 22, strong: false });

    expect(
      readSkillClaims(readWritingEvidence([initial, ...ignored, reopen], wanted)),
    ).toStrictEqual(new Map([[skill.id, "gap"]]));
  });

  it("never counts an answer the exam's zero rule gives zero as strong, whatever its criteria", async () => {
    const { first, sample, second, skill, wanted } = await samplesFixture();
    const zeroReason = "An answer with any identification gets zero.";

    const signed = [
      sample({ block: first, day: 20, zeroReason }),
      sample({ block: second, day: 21, zeroReason }),
    ];

    expect(readSkillClaims(readWritingEvidence(signed, wanted))).toStrictEqual(
      new Map([[skill.id, "gap"]]),
    );
  });
});
