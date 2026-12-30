import { randomUUID } from "node:crypto";
import { writeListeningSet } from "@zoonk/ai/tasks/listening/write-listening-set";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { attemptFixture } from "@zoonk/testing/fixtures/learner";
import { mediaAssetFixture } from "@zoonk/testing/fixtures/library-steps";
import {
  listeningContent,
  listeningGoalFixture,
  listeningSetFixture,
} from "@zoonk/testing/fixtures/listening";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockWrittenListeningSet } from "../../library/listening/_test-utils/written-listening-set";
import { type ListeningExam, loadListeningExam } from "./listening-exam";
import { MAX_SETS_PER_PART, pickListeningSets } from "./pick-listening-sets";
import { findUnvoicedPartSet, writePartSet } from "./prepare-listening-part";

async function loadExam(goalId: string): Promise<ListeningExam> {
  const exam = await loadListeningExam(goalId);

  if (!exam) {
    throw new Error("Expected the goal's exam to have listening.");
  }

  return exam;
}

function firstPart(exam: ListeningExam) {
  const [part] = exam.parts;

  if (!part) {
    throw new Error("Expected a listening part.");
  }

  return part;
}

async function partSet({
  createdAt,
  exam,
  id,
  heldFor,
  voiced = true,
}: {
  createdAt?: Date;
  exam: ListeningExam;
  id?: string;
  heldFor?: "mock" | "test" | null;
  voiced?: boolean;
}) {
  const [skill, media] = await Promise.all([skillFixture(), voiced ? mediaAssetFixture() : null]);

  const set = await listeningSetFixture({
    content: {
      ...listeningContent(),
      scriptLanguage: exam.scriptLanguage,
      task: firstPart(exam).task,
    },
    createdAt,
    examBlueprintId: exam.blueprintId,
    heldFor,
    id,
    language: exam.language,
    mediaAssetId: media?.id ?? null,
  });

  const item = foundRow(
    await db
      .insert(tables.items)
      .values({
        content: {
          context: null,
          isTrue: true,
          misconception: null,
          reason: "Said.",
          statement: "x",
        },
        format: "trueFalse",
        heldFor,
        language: exam.language,
        model: "test",
        promptVersion: "test",
        runId: randomUUID(),
        setId: set.id,
        setPosition: 0,
        skillId: skill.id,
      })
      .returning(),
  );

  return { item, set };
}

describe(loadListeningExam, () => {
  it("reads a language exam's listening parts from its shared notice reading", async () => {
    const { blueprint, goal } = await listeningGoalFixture();

    await expect(loadListeningExam(goal.id)).resolves.toStrictEqual({
      blueprintId: blueprint.id,
      language: "pt",
      name: blueprint.name,
      parts: [
        {
          count: 2,
          plays: 1,
          sectionName: "Listening",
          task: "Part 1: a conversation between two people in an everyday social context",
        },
        {
          count: 2,
          plays: 2,
          sectionName: "Listening",
          task: "Part 2: one speaker talking about local facilities",
        },
      ],
      scriptLanguage: "en",
    });
  });

  it("records in the language the notice says the exam tests, even for a goal that names none", async () => {
    const { blueprint, user } = await listeningGoalFixture();
    const passage = "The test measures your English.";

    const noTarget = await goalFixture({
      examBlueprintId: blueprint.id,
      kind: "exam",
      userId: user.id,
    });

    await db
      .update(tables.examBlueprints)
      .set({
        structure: {
          ...(blueprint.structure as object),
          testedLanguage: { citation: { passage, sourceId: "s" }, language: "en" },
        },
      })
      .where(eq(tables.examBlueprints.id, blueprint.id));

    await expect(loadListeningExam(noTarget.id)).resolves.toMatchObject({
      blueprintId: blueprint.id,
      scriptLanguage: "en",
    });
  });
});

describe(pickListeningSets, () => {
  it("reuses only the instructions in the learner's language when the recording tests the same language", async () => {
    const { goal, user } = await listeningGoalFixture();
    const exam = await loadExam(goal.id);
    const part = firstPart(exam);
    await partSet({ exam: { ...exam, language: "es" } });

    await expect(
      pickListeningSets({
        examBlueprintId: exam.blueprintId,
        language: exam.language,
        parts: [part],
        scriptLanguage: exam.scriptLanguage,
        userId: user.id,
      }),
    ).resolves.toMatchObject([{ needsSet: true, setId: null }]);

    const { set } = await partSet({ exam });

    await expect(
      pickListeningSets({
        examBlueprintId: exam.blueprintId,
        language: exam.language,
        parts: [part],
        scriptLanguage: exam.scriptLanguage,
        userId: user.id,
      }),
    ).resolves.toMatchObject([{ needsSet: false, setId: set.id }]);
  });

  it("uses spare unheard mock sets before the oldest compatible repeats", async () => {
    const { goal, user } = await listeningGoalFixture();
    const exam = await loadExam(goal.id);
    const part = { ...firstPart(exam), count: 1 };

    const [newer, older, fresh] = await Promise.all(
      Array.from({ length: 3 }, () => partSet({ exam, heldFor: "mock" })),
    );

    if (!newer || !older || !fresh) {
      throw new Error("Expected three recordings");
    }

    const sitting = foundRow(
      await db
        .insert(tables.mockExams)
        .values({
          conditions: {},
          sectionStartedAt: new Date(),
          status: "finished",
          userId: user.id,
        })
        .returning(),
    );

    await db
      .insert(tables.mockItemUses)
      .values(
        [newer, older].map(({ item }, index) => ({
          itemId: item.id,
          mockExamId: sitting.id,
          section: 0,
          spentAt: new Date(Date.UTC(2020, 0, 2 - index)),
          userId: user.id,
        })),
      );

    const picks = await pickListeningSets({
      examBlueprintId: exam.blueprintId,
      heldFor: "mock",
      language: exam.language,
      parts: [part, part, part, part],
      reuse: true,
      scriptLanguage: exam.scriptLanguage,
      userId: user.id,
    });

    expect(picks.map(({ needsSet, setId }) => ({ needsSet, setId }))).toStrictEqual([
      { needsSet: false, setId: fresh.set.id },
      { needsSet: false, setId: older.set.id },
      { needsSet: false, setId: newer.set.id },
      { needsSet: true, setId: null },
    ]);
  });

  it("plays a second learner the recording the first one heard, with nothing new to make", async () => {
    const { goal } = await listeningGoalFixture();
    const exam = await loadExam(goal.id);
    const { item, set } = await partSet({ exam });
    const [first, second] = await Promise.all([userFixture(), userFixture()]);

    await attemptFixture({ itemId: item.id, userId: first.id });

    const [secondPick] = await pickListeningSets({
      examBlueprintId: exam.blueprintId,
      language: exam.language,
      parts: exam.parts,
      scriptLanguage: "en",
      userId: second.id,
    });

    expect(secondPick).toMatchObject({ needsSet: false, setId: set.id });
  });

  it("plays unheard sets first, oldest first, then the one heard longest ago, and asks for more", async () => {
    const { goal, user } = await listeningGoalFixture();
    const exam = await loadExam(goal.id);
    const older = await partSet({ createdAt: new Date("2026-09-01T10:00:00Z"), exam });
    const newer = await partSet({ createdAt: new Date("2026-09-02T10:00:00Z"), exam });

    const pick = () =>
      pickListeningSets({
        examBlueprintId: exam.blueprintId,
        language: exam.language,
        parts: exam.parts,
        scriptLanguage: "en",
        userId: user.id,
      });

    await expect(pick()).resolves.toMatchObject([
      { needsSet: false, setId: older.set.id },
      { needsSet: true, setId: null },
    ]);

    await attemptFixture({
      answeredAt: new Date("2026-10-01T10:00:00Z"),
      itemId: newer.item.id,
      userId: user.id,
    });

    await attemptFixture({
      answeredAt: new Date("2026-10-02T10:00:00Z"),
      itemId: older.item.id,
      userId: user.id,
    });

    await expect(pick()).resolves.toMatchObject([{ needsSet: true, setId: newer.set.id }, {}]);
  });

  it("breaks tied creation dates by ID for unheard sets and tied last answers", async () => {
    const { goal, user } = await listeningGoalFixture();
    const exam = await loadExam(goal.id);
    const createdAt = new Date("2026-09-01T10:00:00Z");
    const uniqueId = randomUUID();
    const higher = await partSet({ createdAt, exam, id: `f${uniqueId.slice(1)}` });
    const lower = await partSet({ createdAt, exam, id: `0${uniqueId.slice(1)}` });

    const pick = () =>
      pickListeningSets({
        examBlueprintId: exam.blueprintId,
        language: exam.language,
        parts: exam.parts,
        scriptLanguage: exam.scriptLanguage,
        userId: user.id,
      });

    await expect(pick()).resolves.toMatchObject([{ needsSet: false, setId: lower.set.id }, {}]);

    const answeredAt = new Date("2026-10-01T10:00:00Z");

    await Promise.all([
      attemptFixture({ answeredAt, itemId: higher.item.id, userId: user.id }),
      attemptFixture({ answeredAt, itemId: lower.item.id, userId: user.id }),
    ]);

    await expect(pick()).resolves.toMatchObject([{ needsSet: true, setId: lower.set.id }, {}]);
  });

  it("voices a set whose voicing failed before writing another", async () => {
    const { goal, user } = await listeningGoalFixture();
    const exam = await loadExam(goal.id);
    const { set } = await partSet({ exam, voiced: false });

    const [pick] = await pickListeningSets({
      examBlueprintId: exam.blueprintId,
      language: exam.language,
      parts: exam.parts,
      scriptLanguage: "en",
      userId: user.id,
    });

    expect(pick).toMatchObject({ needsSet: true, setId: null });
    await expect(findUnvoicedPartSet({ exam, part: firstPart(exam) })).resolves.toBe(set.id);
  });
});

describe(writePartSet, () => {
  it("writes nothing more for a part at its most sets", async () => {
    const { goal } = await listeningGoalFixture();
    const exam = await loadExam(goal.id);

    await Promise.all(Array.from({ length: MAX_SETS_PER_PART }, () => partSet({ exam })));

    await expect(writePartSet({ exam, part: firstPart(exam) })).resolves.toBeNull();
    expect(writeListeningSet).not.toHaveBeenCalled();
  });

  it("writes the part's next set on the exam's listening skills", async () => {
    const { goal, listeningSkills } = await listeningGoalFixture();
    const exam = await loadExam(goal.id);
    const part = firstPart(exam);
    const { provenance } = mockWrittenListeningSet();

    const written = await writePartSet({ exam, part });

    expect(writeListeningSet).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        count: part.count,
        exam: exam.name,
        language: "pt",
        plays: part.plays,
        scriptLanguage: "en",
        skills: listeningSkills.map((skill) => ({
          description: skill.description,
          name: skill.name,
          skillId: skill.id,
        })),
        task: part.task,
      }),
      false,
    );

    expect(written).toMatchObject({
      examBlueprintId: exam.blueprintId,
      provenance: { runId: provenance.runId },
    });
  });
});
