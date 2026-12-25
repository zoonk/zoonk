import { prisma } from "@zoonk/db";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { describe, expect, it } from "vitest";
import { mockSession } from "../../_test-utils/mock-session";
import { signInStaffWithPasskey } from "../../_test-utils/staff-approval";
import {
  approve,
  proposeFix,
  signInProposer,
} from "../../content-fixes/_test-utils/content-fix-steps";
import { type OwedFollowUp } from "../../follow-ups/follow-up-contract";
import { endFollowUp, listFollowUps } from "../../follow-ups/follow-up-rows";
import { saveExamWords } from "../../library/exams/words/exam-words-store";
import { toExamText } from "../../library/exams/words/learner-exam";
import { toWrittenPartText } from "../../library/exams/words/written-part-word";
import { listGoalPreparation } from "../../lookahead/goal-preparation";
import { seedPathPersonaCopy } from "../../seed/seed";
import { changeGoalPath } from "../change-goal-plan";
import { refreshGoalPath } from "../refresh-goal-path";
import { decidePathChange } from "./decide-path-change";
import { parsePlanGraph, parsePlanSettings } from "./plan-state";

const SCIENCES = "Ciências da Natureza e suas Tecnologias";

function lessonOrder(goalId: string) {
  return prisma.planItem.findMany({
    orderBy: { position: "asc" },
    select: { lessonId: true, skillId: true },
    where: { kind: "lesson", plan: { goalId } },
  });
}

async function examPersona() {
  const copyKey = crypto.randomUUID();

  const { goalId, userId } = await seedPathPersonaCopy({
    copyKey,
    email: `focus-undo-${copyKey}@zoonk.test`,
    persona: "exam",
  });

  const goal = await prisma.goal.findUniqueOrThrow({ where: { id: goalId } });

  const source = await prisma.examBlueprint.findFirstOrThrow({
    where: { id: goal.examBlueprintId ?? "" },
  });

  const { edition, name, structure, topicFrequency } = toExamText(source);

  const exam = await examBlueprintFixture({
    edition,
    language: source.language,
    name,
    structure,
    topicFrequency,
  });

  await prisma.goal.update({ data: { examBlueprintId: exam.id }, where: { id: goalId } });
  mockSession(userId);

  return { exam, goalId, userId };
}

async function prepareLessons(
  work: Extract<OwedFollowUp, { kind: "prepareGoalLessons" }>,
  selectUpdate?: Parameters<typeof refreshGoalPath>[0]["selectUpdate"],
) {
  const { goalId } = work.input;
  const { userId } = work;

  await refreshGoalPath({ goalId, onConflict: "throw", selectUpdate });
  await listGoalPreparation({ goalId, userId });
  await endFollowUp(work);
}

async function getOwedPreparation(userId: string) {
  const owed = await listFollowUps(userId);
  const work = owed.find(({ kind }) => kind === "prepareGoalLessons");

  if (work?.kind !== "prepareGoalLessons") {
    throw new Error("The plan change did not owe lesson preparation.");
  }

  return work;
}

describe("focus Undo across lesson preparation", () => {
  it.each(["before", "after", "across"])(
    "keeps the pre-focus lesson order when preparation runs %s Undo",
    async (timing) => {
      const { exam, goalId, userId } = await examPersona();
      const before = await lessonOrder(goalId);

      await prisma.$transaction((tx) =>
        saveExamWords(tx, {
          exam: toExamText(exam),
          examBlueprintId: exam.id,
          language: exam.language,
          words: { [toWrittenPartText("Linguagens, Ciências Humanas e redação")]: "Redação" },
        }),
      );

      const edit = await changeGoalPath({
        goalId,
        input: { operations: [{ areas: [SCIENCES, "Estratégia de prova"], kind: "focusAreas" }] },
      });

      if (edit.status !== "applied") {
        throw new Error(`Focus answered ${edit.status}.`);
      }

      await expect(lessonOrder(goalId)).resolves.not.toStrictEqual(before);

      const focusWork = await getOwedPreparation(userId);
      const read = Promise.withResolvers<null>();
      const resume = Promise.withResolvers<null>();

      const holdRefresh = async () => {
        read.resolve(null);
        await resume.promise;
        return {};
      };

      const preparation =
        timing === "after"
          ? null
          : prepareLessons(focusWork, timing === "across" ? holdRefresh : undefined);

      try {
        if (timing === "before") {
          await preparation;
        } else if (timing === "across") {
          await Promise.race([read.promise, preparation]);
        }

        await expect(
          decidePathChange({ changeId: edit.changeId, decision: { status: "undone" }, goalId }),
        ).resolves.toMatchObject({ change: { status: "undone" }, status: "updated" });

        const restored = await prisma.plan.findUniqueOrThrow({
          select: { settings: true },
          where: { goalId },
        });

        expect(parsePlanSettings(restored.settings).focusAreas).toStrictEqual([SCIENCES]);
        await expect(lessonOrder(goalId)).resolves.toStrictEqual(before);
      } finally {
        resume.resolve(null);
        await (preparation ?? prepareLessons(focusWork));
      }

      await prepareLessons(await getOwedPreparation(userId));

      await expect(lessonOrder(goalId)).resolves.toStrictEqual(before);
    },
  );

  it("still undoes after staff rename a subject, under the subject's new name", async () => {
    const { exam, goalId, userId } = await examPersona();
    const before = await lessonOrder(goalId);
    const renamed = "Ciências da Natureza e Tecnologia";
    const { structure } = toExamText(exam);

    const { graph } = await prisma.plan.findUniqueOrThrow({ where: { goalId } });

    const studied = [...new Set(parsePlanGraph(graph).skills.flatMap(({ area }) => area ?? []))];

    const edit = await changeGoalPath({
      goalId,
      input: { operations: [{ areas: studied.slice(0, 2), kind: "focusAreas" }] },
    });

    if (edit.status !== "applied") {
      throw new Error(`Focus answered ${edit.status}.`);
    }

    await signInProposer();

    const fix = await proposeFix({
      changes: [
        {
          id: exam.id,
          model: "ExamBlueprint",
          set: {
            structure: {
              ...structure,
              subjects: structure.subjects.map((subject) =>
                subject.name === SCIENCES ? { ...subject, name: renamed } : subject,
              ),
            },
          },
        },
      ],
      reason: "Use the notice's name",
    });

    const approver = await signInStaffWithPasskey();
    await approve({ fixId: fix.id, key: approver.key });
    mockSession(userId);

    await prepareLessons(await getOwedPreparation(userId));

    await expect(
      decidePathChange({ changeId: edit.changeId, decision: { status: "undone" }, goalId }),
    ).resolves.toMatchObject({ change: { status: "undone" }, status: "updated" });

    const restored = await prisma.plan.findUniqueOrThrow({ where: { goalId } });
    const areas = parsePlanGraph(restored.graph).skills.map((skill) => skill.area);

    expect(parsePlanSettings(restored.settings).focusAreas).toStrictEqual([renamed]);
    expect(areas).toContain(renamed);
    expect(areas).not.toContain(SCIENCES);
    await expect(lessonOrder(goalId)).resolves.toStrictEqual(before);
  });
});
