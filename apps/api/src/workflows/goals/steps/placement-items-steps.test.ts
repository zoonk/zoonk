import { loadSkillDataTables } from "@zoonk/core/library/data-tables/load-data-tables";
import { drawGeneratedItems } from "@zoonk/core/library/items/item-visuals";
import { db } from "@zoonk/db";
import { dataTableFixture, lessonDataTableFixture } from "@zoonk/testing/fixtures/data-tables";
import { lessonSkillFixture, libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { describe, expect, it } from "vitest";
import {
  generatedMultipleChoice,
  keyChecked,
} from "../../../../../../packages/core/src/library/items/_test-utils/generated-items";
import { regionLiteracyChart } from "../../../../../../packages/core/src/library/quality/_test-utils/data-tables";
import { taskResult } from "../../_test-utils/recorded-outputs";
import { storePlacementBatchStep } from "./placement-items-steps";

describe(storePlacementBatchStep, () => {
  it("stores a question drawn from another skill's confirmed table in the batch", async () => {
    const [sourceSkill, questionSkill, lesson, table] = await Promise.all([
      skillFixture({ language: "pt" }),
      skillFixture({ language: "pt" }),
      libraryLessonFixture({ language: "pt", visibility: "public" }),
      dataTableFixture(),
    ]);

    await Promise.all([
      lessonSkillFixture({ lessonId: lesson.id, skillId: sourceSkill.id }),
      lessonDataTableFixture({ dataTableId: table.id, lessonId: lesson.id }),
    ]);

    const skills = [sourceSkill, questionSkill].map((skill) => ({
      ...skill,
      contentOwner: { organizationId: null, teamOnly: false },
      exam: null,
      needsQuick: true,
      quickCount: 1,
      tapCount: 0,
      tapsNeeded: 0,
      usedSituations: [],
    }));

    const dataTables = await loadSkillDataTables(skills.map((skill) => skill.id));

    const question = generatedMultipleChoice({
      options: [
        {
          isCorrect: true,
          misconception: null,
          reason: "O Sul tem a barra mais alta.",
          text: "Sul",
        },
        {
          isCorrect: false,
          misconception: "Confunde a primeira barra com a mais alta",
          reason: "A barra do Norte é mais baixa que a do Sul.",
          text: "Norte",
        },
        {
          isCorrect: false,
          misconception: "Interpreta a menor barra como a maior",
          reason: "O Nordeste tem a barra mais baixa.",
          text: "Nordeste",
        },
      ],
      question: "Qual região do gráfico tem a maior taxa de alfabetização?",
      visual: regionLiteracyChart({
        categoryLabel: "Região",
        table: table.id,
        title: "Taxa de alfabetização por região, 2022",
        valueLabel: "Taxa de alfabetização",
      }),
    });

    const quick = drawGeneratedItems({ items: [question], tables: dataTables }).map((item) =>
      keyChecked(item),
    );

    expect(quick).toHaveLength(1);

    const { provenance } = taskResult(null);

    const stored = await storePlacementBatchStep({
      items: [
        { quick: [], selectAll: [], taps: [] },
        { quick, selectAll: [], taps: [] },
      ],
      provenance,
      quickFormat: "multipleChoice",
      skills,
      workflowRunId: crypto.randomUUID(),
    });

    await expect(
      db.query.items.findMany({
        columns: { content: true, sourceId: true },
        where: { format: "multipleChoice", skillId: questionSkill.id },
      }),
    ).resolves.toStrictEqual([
      {
        content: expect.objectContaining({
          question: question.question,
          visual: expect.objectContaining({
            drawnFrom: expect.objectContaining({ table: table.id }),
          }),
        }),
        sourceId: table.sourceId,
      },
    ]);

    expect(stored).toStrictEqual([questionSkill.id]);
  });
});
