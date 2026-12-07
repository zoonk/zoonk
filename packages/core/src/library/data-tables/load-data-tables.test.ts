import { dataTableFixture, lessonDataTableFixture } from "@zoonk/testing/fixtures/data-tables";
import { lessonSkillFixture, libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { describe, expect, it } from "vitest";
import { loadLessonDataTables, loadSkillDataTables } from "./load-data-tables";

describe(loadLessonDataTables, () => {
  it("returns the confirmed tables linked to the lesson, never a miss", async () => {
    const [lesson, confirmed, miss] = await Promise.all([
      libraryLessonFixture(),
      dataTableFixture(),
      dataTableFixture({ observations: undefined, sourceHash: null, sourceId: null, title: null }),
    ]);

    await Promise.all([
      lessonDataTableFixture({ dataTableId: confirmed.id, lessonId: lesson.id }),
      lessonDataTableFixture({ dataTableId: miss.id, lessonId: lesson.id }),
    ]);

    const tables = await loadLessonDataTables(lesson.id);

    expect(tables.map((table) => table.id)).toStrictEqual([confirmed.id]);

    expect(tables[0]).toMatchObject({
      observations: [
        { id: "o1", printed: "91.84", row: "Norte", status: "value", value: 91.84 },
        { id: "o2" },
        { id: "o3" },
        { id: "o4" },
        { id: "o5" },
      ],
      publication: "Censo Demográfico 2022",
      sourceHash: confirmed.sourceHash,
      sourceId: confirmed.sourceId,
      url: "https://sidra.ibge.gov.br/tabela/10091",
    });
  });
});

describe(loadSkillDataTables, () => {
  it("reads tables only through lessons that teach the skills", async () => {
    const [taughtSkill, otherSkill, taught, other, unlinked] = await Promise.all([
      skillFixture(),
      skillFixture(),
      libraryLessonFixture(),
      libraryLessonFixture(),
      dataTableFixture(),
    ]);

    const [taughtTable, otherTable] = await Promise.all([dataTableFixture(), dataTableFixture()]);

    await Promise.all([
      lessonSkillFixture({ lessonId: taught.id, skillId: taughtSkill.id }),
      lessonSkillFixture({ lessonId: other.id, skillId: otherSkill.id }),
      lessonDataTableFixture({ dataTableId: taughtTable.id, lessonId: taught.id }),
      lessonDataTableFixture({ dataTableId: otherTable.id, lessonId: other.id }),
    ]);

    const tables = await loadSkillDataTables([taughtSkill.id]);

    expect(tables.map((table) => table.id)).toStrictEqual([taughtTable.id]);
    expect(tables.map((table) => table.id)).not.toContain(unlinked.id);
    await expect(loadSkillDataTables([])).resolves.toStrictEqual([]);
  });

  it("never reads a private lesson's tables", async () => {
    const [skill, privateLesson, table] = await Promise.all([
      skillFixture(),
      libraryLessonFixture({ visibility: "private" }),
      dataTableFixture(),
    ]);

    await Promise.all([
      lessonSkillFixture({ lessonId: privateLesson.id, skillId: skill.id }),
      lessonDataTableFixture({ dataTableId: table.id, lessonId: privateLesson.id }),
    ]);

    await expect(loadSkillDataTables([skill.id])).resolves.toStrictEqual([]);
  });
});
