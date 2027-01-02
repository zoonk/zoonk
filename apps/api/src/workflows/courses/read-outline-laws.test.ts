import { randomUUID } from "node:crypto";
import { generateCourseOutline } from "@zoonk/ai/tasks/curriculum/course-outline";
import { generateSearchTerms } from "@zoonk/ai/tasks/identity/library-search-terms";
import { generateLessonLaws } from "@zoonk/ai/tasks/lesson-laws/lesson-laws";
import { findOfficialSources } from "@zoonk/ai/tasks/research/find-official-sources";
import { type CourseOutline } from "@zoonk/core/library/curriculum/save-outline-chapter";
import { recordSourceLookup } from "@zoonk/core/library/sources/source-lookups";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { sourceFixture } from "@zoonk/testing/fixtures/sources";
import { taskResult } from "@zoonk/testing/task-result";
import { describe, expect, it, vi } from "vitest";
import { recordedOutput } from "../_test-utils/recorded-outputs";
import { courseOutlineWorkflow } from "./course-outline-workflow";

vi.mock("@zoonk/ai/tasks/curriculum/course-outline", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  generateCourseOutline: vi.fn(),
}));

const LONG_RULE = "O escrevente registra o ato no sistema e certifica nos autos. ".repeat(120);

const RULES_TEXT = [
  "NORMAS DE SERVIÇO",
  "CAPÍTULO III",
  "DOS OFÍCIOS DE JUSTIÇA",
  "Seção I",
  "Da Autuação e Numeração",
  "de Feitos",
  `Art. 1º ${LONG_RULE}`,
  "Art. 2º Aplica-se o disposto na",
  "Seção II do Capítulo III deste provimento.",
  "Seção II",
  "Prov. CG 17/2016.",
  "Das Certidões",
  "Prov. CG 17/2016.",
  `Art. 3º ${LONG_RULE}`,
].join("\n");

describe("courseOutlineWorkflow reading an exam's laws", () => {
  it("outlines a skill that names a rule by its number from what the rule's parts regulate", async () => {
    const name = `Normas da Corregedoria ${randomUUID()}`;

    const law = {
      articles: [],
      country: "BR",
      language: "pt",
      name,
      officialDomains: ["tjsp.jus.br"],
      queries: [name],
      searchTerms: [name],
    };

    const [course, skill, source] = await Promise.all([
      courseFixture({ language: "pt", outlineStatus: "pending" }),
      skillFixture({ language: "pt", name: `Aplicar a Seção II ${randomUUID()}` }),
      sourceFixture({
        extractedText: RULES_TEXT,
        language: "pt",
        structure: { images: 0, pages: null, topic: "regulation" },
        title: name,
        url: `https://www.tjsp.jus.br/${randomUUID()}.pdf`,
      }),
    ]);

    const { articles: _, country, ...lookup } = law;

    await recordSourceLookup({
      source: { ...lookup, issuer: country, kind: "law" },
      sourceId: source.id,
    });

    vi.mocked(generateLessonLaws).mockResolvedValue(taskResult({ guidelines: [], laws: [law] }));

    vi.mocked(generateSearchTerms).mockImplementation(async ({ subjects }) =>
      taskResult({ subjects: subjects.map(() => ({ terms: [randomUUID()] })) }),
    );

    vi.mocked(generateCourseOutline).mockResolvedValue(
      taskResult(recordedOutput<CourseOutline>("course-outline")),
    );

    await courseOutlineWorkflow({
      bands: [
        {
          level: "intermediate",
          skills: [
            { description: skill.description, id: skill.id, key: "certidoes", name: skill.name },
          ],
        },
      ],
      courseId: course.id,
      scope: {
        exams: [{ name: "Concurso", style: "Five options." }],
        generalGoal: null,
        language: "pt",
        ownerId: null,
        targetLanguage: null,
        teamId: null,
      },
    });

    expect(vi.mocked(generateCourseOutline).mock.calls[0]?.[0].laws).toStrictEqual([
      {
        name,
        parts: [
          "CAPÍTULO III DOS OFÍCIOS DE JUSTIÇA Seção I Da Autuação e Numeração de Feitos: Art. 1º – Art. 2º",
          "Seção II Das Certidões: Art. 3º – Art. 3º",
        ].join("\n"),
      },
    ]);

    expect(findOfficialSources).not.toHaveBeenCalled();
  });
});
