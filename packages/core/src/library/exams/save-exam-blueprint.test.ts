import { randomUUID } from "node:crypto";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { examIdentityFixture, sourceFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { revalidateTag } from "next/cache";
import { describe, expect, it } from "vitest";
import { generatedProvenance } from "../../_test-utils/generated-provenance";
import { mergeIntoSharedCopy, uploadWithSharedCopyFixture } from "../../_test-utils/merged-upload";
import { getExamBlueprintCacheTag } from "../../cache/tags";
import { listExamChoiceViews } from "../../exams/choices/exam-choice-views";
import { readExamPicks } from "../../exams/choices/exam-choices";
import { blueprintStructure } from "./_test-utils/exam-structure";
import {
  type BlueprintContent,
  examEditionSchema,
  examStructureSchema,
} from "./blueprint-contract";
import { separateProvisionalDays } from "./exam-days-check";
import { type ExamIdentity, buildExamIdentityKey } from "./exam-identity";
import { findNoticeReading } from "./notice-reading";
import { previewExamBlueprintChanges, saveExamBlueprint } from "./save-exam-blueprint";
import { loadLearnerBlueprint, readLearnerExamStructure } from "./words/learner-exam";

const PROVENANCE = generatedProvenance({ generatedAt: new Date("2026-09-26T12:00:00.000Z") });

function identity(overrides: Partial<ExamIdentity> = {}): Promise<ExamIdentity> {
  return examIdentityFixture({ board: "Cebraspe", role: "Analista Judiciário", ...overrides });
}

function content({
  questions,
  sourceHash,
  sourceId,
}: {
  questions: number;
  sourceHash: string;
  sourceId: string;
}): BlueprintContent {
  const citation = { passage: `A prova objetiva terá ${questions} itens.`, sourceId };

  return {
    edition: {
      annexHashes: {},
      check: null,
      citations: [],
      dates: [
        {
          citation,
          date: "2026-10-05",
          kind: "registrationEnd",
          label: "Fim das inscrições",
          startTime: null,
        },
        { citation, date: "2026-11-22", kind: "exam", label: "Prova objetiva", startTime: "08:00" },
      ],
      noticeUrl: "https://www.cebraspe.org.br/edital.pdf",
      questionCount: questions,
      sourceHash,
      timeZone: "America/Sao_Paulo",
      year: 2026,
    },
    structure: blueprintStructure({
      formats: [{ citation, description: "Certo ou errado", kind: "trueFalse", options: null }],
      mock: {
        citations: [citation],
        scoring: {
          description: "Um item errado anula um item certo.",
          method: "wrongCancelsRight",
        },
        sections: [{ day: 1, kind: "objective", minutes: 240, name: "Prova objetiva", questions }],
        timeLimitMinutes: 240,
        totalQuestions: questions,
      },
      rules: [{ citation, text: "Um item errado anula um item certo." }],
      subjects: [
        {
          citation,
          name: "Direito Constitucional",
          questions,
          topics: ["Direitos fundamentais"],
          weight: null,
        },
      ],
    }),
    topicFrequency: [],
  };
}

function withSyllabus({
  base,
  examDate,
  names,
  year,
}: {
  base: BlueprintContent;
  examDate: string | null;
  names: string[];
  year: number;
}): BlueprintContent {
  const [first] = base.structure.subjects;

  if (!first) {
    throw new Error("The base content has a subject to copy.");
  }

  return {
    ...base,
    edition: {
      ...base.edition,
      dates: base.edition.dates.flatMap((date) => {
        if (date.kind !== "exam") {
          return [date];
        }

        return examDate ? [{ ...date, date: examDate }] : [];
      }),
      year,
    },
    structure: {
      ...base.structure,
      subjects: names.map((name) => ({ ...first, name, questions: null, topics: [`${name} 1`] })),
    },
  };
}

function ranking(name: string) {
  return {
    basis: "questões de 2020 a 2025",
    board: "Cebraspe",
    name,
    source: { title: null, url: "https://example.com/assuntos" },
    topics: [{ appearances: 9, level: "high" as const, topic: `${name} 1` }],
  };
}

function subjectNames(blueprint: { structure: unknown }): string[] {
  return examStructureSchema.parse(blueprint.structure).subjects.map((subject) => subject.name);
}

describe(saveExamBlueprint, () => {
  it("a reread keeps a timetable marked Datas previstas as estimates without losing the deadline", async () => {
    const text = [
      "CRONOGRAMA PREVISTO",
      "| Atividade | Datas previstas |",
      "| Fim das inscrições | 05/10/2026 |",
      "| Aplicação das provas | 22/11/2026 |",
    ].join("\n");

    const source = await sourceFixture({ extractedText: text, language: "pt" });

    const input = {
      board: "Cebraspe",
      identity: await identity(),
      provenance: PROVENANCE,
      sourceId: source.id,
    };

    const read = content({ questions: 120, sourceHash: source.contentHash, sourceId: source.id });
    const day = read.edition.dates[1]!;
    day.citation = { passage: "Aplicação das provas | 22/11/2026", sourceId: source.id };

    await saveExamBlueprint({ ...input, content: read });

    const edition = separateProvisionalDays({
      documents: [{ sourceId: source.id, text }],
      edition: { ...read.edition, dates: [day] },
    });

    const saved = await saveExamBlueprint({ ...input, content: { ...read, edition } });

    expect(saved.blueprint).toMatchObject({
      edition: { dates: [{ kind: "registrationEnd" }], expectedFrom: { dates: [day] } },
      examDate: null,
      registrationEndsAt: new Date("2026-10-05"),
      validUntil: null,
    });
  });

  it.each([false, true])(
    "keeps the same ENEM language across a reordered reading with new names (translation deferred: %s)",
    async (deferred) => {
      const source = await sourceFixture({ language: "pt" });

      const input = {
        identity: await identity({ name: `ENEM ${randomUUID()}` }),
        provenance: PROVENANCE,
        sourceId: source.id,
      };

      const original = content({
        questions: 5,
        sourceHash: source.contentHash,
        sourceId: source.id,
      });

      function reading(choiceGroup: string, options: string[][]) {
        return {
          ...original,
          structure: examStructureSchema.parse({
            ...original.structure,
            subjects: options.map(([name, shortName]) => ({
              choiceGroup,
              citation: { passage: "Inglês ou Espanhol", sourceId: source.id },
              name,
              questions: 5,
              shortName,
              topics: [],
              weight: null,
            })),
          }),
        };
      }

      const { blueprint } = await saveExamBlueprint({
        ...input,
        content: reading("Língua estrangeira", [
          ["Inglês", "Inglês"],
          ["Espanhol", "Espanhol"],
        ]),
      });

      const user = await userFixture();

      const goal = await goalFixture({
        examBlueprintId: blueprint.id,
        kind: "exam",
        language: "pt",
        userId: user.id,
      });

      const plan = await planFixture({
        goalId: goal.id,
        settings: { examChoices: [{ group: "Língua estrangeira", subjects: ["Inglês"] }] },
      });

      const reader = await userFixture();

      const english = await goalFixture({
        examBlueprintId: blueprint.id,
        kind: "exam",
        language: "en",
        userId: reader.id,
      });

      const translated = await planFixture({
        goalId: english.id,
        settings: { examChoices: [{ group: "Foreign language", subjects: ["English"] }] },
      });

      await db
        .insert(tables.examBlueprintWords)
        .values({
          examBlueprintId: blueprint.id,
          language: "en",
          registered: deferred,
          wordedAt: new Date(),
          words: {
            ...(deferred ? {} : { Idioma: "Language", "Língua Inglesa": "English paper" }),
            Espanhol: "Spanish",
            Inglês: "English",
            "Língua estrangeira": "Foreign language",
          },
        });

      await saveExamBlueprint({
        ...input,
        content: reading("Idioma", [
          ["Língua Espanhola", "Espanhol"],
          ["Língua Inglesa", "Inglês"],
        ]),
        deferred: deferred ? ["en"] : [],
      });

      await expect(
        db.query.plans.findFirst({ where: { id: plan.id } }).then(foundRow),
      ).resolves.toMatchObject({
        settings: { examChoices: [{ group: "Idioma", subjects: ["Língua Inglesa"] }] },
      });

      const saved = foundRow(await db.query.plans.findFirst({ where: { id: translated.id } }));

      const structure = readLearnerExamStructure(
        await loadLearnerBlueprint({ examBlueprintId: blueprint.id, language: "en" }),
      );

      expect(
        structure && listExamChoiceViews({ picks: readExamPicks(saved.settings), structure }),
      ).toMatchObject([
        deferred
          ? { group: "Foreign language", subjects: ["English"] }
          : { group: "Language", subjects: ["English paper"] },
      ]);
    },
  );

  it("creates the canonical blueprint with the dates freshness reads", async () => {
    const source = await sourceFixture({ language: "pt" });
    const examIdentity = await identity();

    const saved = await saveExamBlueprint({
      board: "Cebraspe",
      content: content({ questions: 120, sourceHash: source.contentHash, sourceId: source.id }),
      identity: examIdentity,
      provenance: PROVENANCE,
      sourceId: source.id,
    });

    expect(saved.created).toBe(true);

    expect(saved.blueprint).toMatchObject({
      board: "Cebraspe",
      examDate: new Date("2026-11-22T00:00:00.000Z"),
      identityKey: buildExamIdentityKey(examIdentity),
      model: PROVENANCE.model,
      registrationEndsAt: new Date("2026-10-05T00:00:00.000Z"),
      sourceId: source.id,
      validUntil: new Date("2026-11-22T00:00:00.000Z"),
    });

    expect(revalidateTag).toHaveBeenCalledWith(getExamBlueprintCacheTag(saved.blueprint.id), {
      expire: 0,
    });
  });

  it("keeps a fetched notice valid until the exam, and leaves uploads alone", async () => {
    const [notice, upload] = await Promise.all([
      sourceFixture({ language: "pt", validUntil: new Date("2026-10-26T00:00:00.000Z") }),
      sourceFixture({ kind: "upload", language: "pt", validUntil: null }),
    ]);

    await Promise.all(
      [notice, upload].map(async (source) =>
        saveExamBlueprint({
          content: content({ questions: 90, sourceHash: source.contentHash, sourceId: source.id }),
          identity: await identity(),
          provenance: PROVENANCE,
          sourceId: source.id,
        }),
      ),
    );

    const stored = await db.query.sources.findMany({
      columns: { id: true, validUntil: true },
      where: { id: { in: [notice.id, upload.id] } },
    });

    expect(new Map(stored.map((source) => [source.id, source.validUntil]))).toStrictEqual(
      new Map([
        [notice.id, new Date("2026-11-22T00:00:00.000Z")],
        [upload.id, null],
      ]),
    );
  });

  it("updates only what changed on a new reading and records the learner notice", async () => {
    const [source, corrected] = await Promise.all([
      sourceFixture({ language: "pt" }),
      sourceFixture({ language: "pt" }),
    ]);

    const examIdentity = await identity();
    const first = content({ questions: 120, sourceHash: source.contentHash, sourceId: source.id });

    const created = await saveExamBlueprint({
      content: first,
      identity: examIdentity,
      provenance: PROVENANCE,
      sourceId: source.id,
    });

    const citing = await libraryLessonFixture({ contentStatus: "completed" });

    await libraryStepFixture({
      generatedAt: new Date(Date.now() - 60_000),
      lessonId: citing.id,
      sourceId: source.id,
    });

    const next = content({
      questions: 100,
      sourceHash: corrected.contentHash,
      sourceId: corrected.id,
    });

    const preview = await previewExamBlueprintChanges({ content: next, identity: examIdentity });

    expect(preview?.map((change) => change.field)).toStrictEqual([
      "subjects",
      "mock",
      "edition.questionCount",
    ]);

    const updated = await saveExamBlueprint({
      content: next,
      identity: examIdentity,
      notice: {
        message: "O edital mudou: a prova agora tem 100 itens.",
        provenance: { ...PROVENANCE, model: "google/gemini-3.8-flash", runId: "run-2" },
      },
      provenance: { ...PROVENANCE, runId: "run-3" },
      sourceId: corrected.id,
    });

    expect(updated.created).toBe(false);
    expect(updated.blueprint.id).toBe(created.blueprint.id);
    expect(updated.blueprint.runId).toBe("run-3");
    expect(updated.blueprint.structure).toMatchObject({ rules: first.structure.rules });

    const notices = await db.query.sourceChangeNotices.findMany({
      where: { examBlueprintId: created.blueprint.id },
    });

    expect(notices).toMatchObject([
      {
        contentHash: corrected.contentHash,
        fields: ["subjects", "mock", "edition.questionCount"],
        language: "pt",
        message: "O edital mudou: a prova agora tem 100 itens.",
        model: "google/gemini-3.8-flash",
        previousHash: source.contentHash,
        sourceId: corrected.id,
      },
    ]);

    await expect(
      db.$count(
        tables.contentReviewFlags,
        matching.contentReviewFlags({
          lessonId: citing.id,
          noticeId: foundRow(notices).id,
          status: "open",
        }),
      ),
    ).resolves.toBe(1);
  });

  it("records no notice when a new reading says the same thing", async () => {
    const source = await sourceFixture({ language: "pt" });
    const examIdentity = await identity();
    const first = content({ questions: 80, sourceHash: source.contentHash, sourceId: source.id });

    const created = await saveExamBlueprint({
      content: first,
      identity: examIdentity,
      provenance: PROVENANCE,
      sourceId: source.id,
    });

    const saved = await saveExamBlueprint({
      content: { ...first, edition: { ...first.edition, sourceHash: "new-hash" } },
      identity: examIdentity,
      notice: { message: "Nothing changed", provenance: PROVENANCE },
      provenance: { ...PROVENANCE, runId: "run-ignored" },
      sourceId: source.id,
    });

    expect(saved.changes).toStrictEqual([]);
    expect(saved.blueprint.runId).toBe(created.blueprint.runId);
    expect(saved.blueprint.edition).toMatchObject({ sourceHash: "new-hash" });

    await expect(
      db.$count(
        tables.sourceChangeNotices,
        eq(tables.sourceChangeNotices.examBlueprintId, created.blueprint.id),
      ),
    ).resolves.toBe(0);
  });

  it("forgets past papers a clearly other board wrote, and keeps those that may be the exam's own", async () => {
    const source = await sourceFixture({ language: "pt" });
    const first = content({ questions: 80, sourceHash: source.contentHash, sourceId: source.id });
    const pastSource = { title: "Distribuição", url: "https://example.com/fgv" };
    const checkedAt = "2026-01-10T00:00:00.000Z";

    const pastOf = (board: string) => ({
      pastOptions: { board, checkedAt, options: 5, source: { url: pastSource.url } },
      pastQuestions: {
        board,
        checkedAt,
        edition: "2022",
        source: pastSource,
        subjects: [{ name: "Direito Constitucional", questions: 20 }],
      },
      pastTopicFrequency: {
        checkedAt,
        subjects: [
          {
            basis: `questões da ${board}`,
            board,
            name: "Direito Constitucional",
            source: pastSource,
            topics: [{ appearances: 12, level: "high" as const, topic: "Direitos fundamentais" }],
          },
        ],
      },
    });

    const nameBoardAfterLookups = async ({
      board,
      counted,
    }: {
      board: string;
      counted: string;
    }) => {
      const examIdentity = await identity();
      const past = pastOf(counted);

      await saveExamBlueprint({
        content: { ...first, structure: { ...first.structure, ...past } },
        identity: examIdentity,
        provenance: PROVENANCE,
        sourceId: source.id,
      });

      const saved = await saveExamBlueprint({
        board,
        content: first,
        identity: examIdentity,
        provenance: PROVENANCE,
        sourceId: source.id,
      });

      return { past, structure: saved.blueprint.structure };
    };

    const other = await nameBoardAfterLookups({ board: "Cebraspe", counted: "FGV" });

    expect(other.structure).not.toHaveProperty("pastOptions");
    expect(other.structure).not.toHaveProperty("pastQuestions");

    expect(examStructureSchema.parse(other.structure).pastTopicFrequency).toStrictEqual({
      checkedAt: null,
      subjects: [],
    });

    const alias = await nameBoardAfterLookups({ board: "Fundação Getúlio Vargas", counted: "FGV" });

    expect(alias.structure).toMatchObject(alias.past);

    const acronym = await nameBoardAfterLookups({
      board: "IDEPI",
      counted: "Instituto para o Desenvolvimento do Ensino, Pesquisa e Inovação",
    });

    expect(acronym.structure).toMatchObject(acronym.past);
  });

  it("takes a later notice's syllabus, in the same year or at the same address, keeping research only for unchanged subjects", async () => {
    const [first, second] = await Promise.all([
      sourceFixture({ language: "pt" }),
      sourceFixture({ language: "pt" }),
    ]);

    const examIdentity = await identity();

    const read = ({
      names,
      source,
      structure,
      year,
    }: {
      names: string[];
      source: typeof first;
      structure?: Partial<BlueprintContent["structure"]>;
      year: number;
    }) => {
      const reading = withSyllabus({
        base: content({
          questions: 50,
          sourceHash: `${source.contentHash}-${year}-${names.join(",")}`,
          sourceId: source.id,
        }),
        examDate: null,
        names,
        year,
      });

      return saveExamBlueprint({
        content: { ...reading, structure: { ...reading.structure, ...structure } },
        identity: examIdentity,
        provenance: PROVENANCE,
        sourceId: source.id,
      });
    };

    await read({
      names: ["Contabilidade Geral", "Perícia Contábil"],
      source: first,
      structure: {
        pastTopicFrequency: {
          checkedAt: "2026-10-01T00:00:00.000Z",
          subjects: [ranking("Contabilidade Geral"), ranking("Perícia Contábil")],
        },
      },
      year: 2026,
    });

    const sameYear = await read({
      names: ["Contabilidade Geral", "Ética Profissional"],
      source: second,
      year: 2026,
    });

    expect(subjectNames(sameYear.blueprint)).toStrictEqual([
      "Contabilidade Geral",
      "Ética Profissional",
    ]);

    expect(
      examStructureSchema.parse(sameYear.blueprint.structure).pastTopicFrequency,
    ).toStrictEqual({ checkedAt: null, subjects: [ranking("Contabilidade Geral")] });

    const sameAddress = await read({
      names: ["Contabilidade Aplicada ao Setor Público"],
      source: second,
      year: 2027,
    });

    expect(subjectNames(sameAddress.blueprint)).toStrictEqual([
      "Contabilidade Aplicada ao Setor Público",
    ]);
  });

  it("takes a re-read's new exam day and keeps a subject its check finds missing", async () => {
    const notice = await sourceFixture({ language: "pt" });
    const examIdentity = await identity();

    const reading = ({ examDate, names }: { examDate: string; names: string[] }) =>
      withSyllabus({
        base: content({
          questions: 80,
          sourceHash: `${notice.contentHash}-${examDate}`,
          sourceId: notice.id,
        }),
        examDate,
        names,
        year: 2026,
      });

    await saveExamBlueprint({
      content: reading({ examDate: "2026-12-13", names: ["Direito Civil", "Ética Profissional"] }),
      identity: examIdentity,
      provenance: PROVENANCE,
      sourceId: notice.id,
    });

    const reread = reading({ examDate: "2026-12-20", names: ["Direito Civil"] });

    const missed = {
      citation: { passage: "Ética Profissional: 8 questões", sourceId: notice.id },
      kind: "missingSubject" as const,
      name: "Ética Profissional",
    };

    const check = { checkedAt: new Date().toISOString(), problems: [missed] };

    const saved = await saveExamBlueprint({
      content: { ...reread, edition: { ...reread.edition, check } },
      identity: examIdentity,
      provenance: PROVENANCE,
      sourceId: notice.id,
    });

    expect(saved.blueprint.examDate).toStrictEqual(new Date("2026-12-20T00:00:00.000Z"));
    expect(subjectNames(saved.blueprint)).toStrictEqual(["Direito Civil", "Ética Profissional"]);
  });

  it("keeps the counts a missing annex would have given, takes the notice's other changes, and records the annex", async () => {
    const [notice, annex] = await Promise.all([
      sourceFixture({ language: "pt" }),
      sourceFixture({
        language: "pt",
        url: `https://board.example.org/anexo-iii-${randomUUID()}.pdf`,
      }),
    ]);

    const examIdentity = await identity();

    const reading = ({ counted, examDate }: { counted: boolean; examDate: string }) => {
      const base = withSyllabus({
        base: content({
          questions: 35,
          sourceHash: `${notice.contentHash}-${examDate}`,
          sourceId: notice.id,
        }),
        examDate,
        names: ["Língua Portuguesa", "Raciocínio Lógico"],
        year: 2026,
      });

      return {
        ...base,
        edition: { ...base.edition, sourceIds: counted ? [notice.id, annex.id] : [notice.id] },
        structure: {
          ...base.structure,
          subjects: base.structure.subjects.map((subject, index) => ({
            ...subject,
            questions: counted ? ([10, 5][index] ?? null) : null,
          })),
        },
      };
    };

    await saveExamBlueprint({
      content: reading({ counted: true, examDate: "2026-12-13" }),
      identity: examIdentity,
      provenance: PROVENANCE,
      sourceId: notice.id,
    });

    const uncounted = reading({ counted: false, examDate: "2026-12-20" });

    const missingCount = (subject: string, questions: number) => ({
      citation: { passage: `${subject}: ${questions} questões`, sourceId: annex.id },
      kind: "missingCount" as const,
      questions,
      subject,
    });

    const check = {
      checkedAt: new Date().toISOString(),
      problems: [missingCount("Língua Portuguesa", 10), missingCount("Raciocínio Lógico", 5)],
    };

    const saved = await saveExamBlueprint({
      content: { ...uncounted, edition: { ...uncounted.edition, check } },
      identity: examIdentity,
      notDownloaded: [annex.url ?? ""],
      provenance: PROVENANCE,
      sourceId: notice.id,
    });

    expect(saved.blueprint.examDate).toStrictEqual(new Date("2026-12-20T00:00:00.000Z"));

    expect(
      examStructureSchema
        .parse(saved.blueprint.structure)
        .subjects.map((subject) => subject.questions),
    ).toStrictEqual([10, 5]);

    expect(examEditionSchema.parse(saved.blueprint.edition).sourceIds).toStrictEqual([
      notice.id,
      annex.id,
    ]);
  });

  it("takes the next reading after a false finding, carrying over only the subject it names", async () => {
    const notice = await sourceFixture({ language: "pt" });
    const examIdentity = await identity();

    const read = async ({ examDate, missing }: { examDate: string; missing?: string }) => {
      const base = withSyllabus({
        base: content({
          questions: 80,
          sourceHash: `${notice.contentHash}-${examDate}`,
          sourceId: notice.id,
        }),
        examDate,
        names: ["Direito Civil", "Direito Penal"],
        year: 2026,
      });

      const problems = missing
        ? [
            {
              citation: { passage: missing, sourceId: notice.id },
              kind: "missingSubject" as const,
              name: missing,
            },
          ]
        : [];

      return saveExamBlueprint({
        content: {
          ...base,
          edition: { ...base.edition, check: { checkedAt: new Date().toISOString(), problems } },
        },
        identity: examIdentity,
        provenance: PROVENANCE,
        sourceId: notice.id,
      });
    };

    await read({ examDate: "2026-12-13" });
    await read({ examDate: "2026-12-20", missing: "Direito Tributário" });
    const next = await read({ examDate: "2026-12-27", missing: "Direito Tributário" });

    expect(next.blueprint.examDate).toStrictEqual(new Date("2026-12-27T00:00:00.000Z"));
    expect(subjectNames(next.blueprint)).toStrictEqual(["Direito Civil", "Direito Penal"]);
  });

  it("tells learners nothing when the same document is read again", async () => {
    const source = await sourceFixture({ language: "pt" });
    const examIdentity = await identity();
    const first = content({ questions: 80, sourceHash: source.contentHash, sourceId: source.id });

    await saveExamBlueprint({
      content: first,
      identity: examIdentity,
      provenance: PROVENANCE,
      sourceId: source.id,
    });

    const reread = content({ questions: 90, sourceHash: source.contentHash, sourceId: source.id });

    await expect(
      previewExamBlueprintChanges({ content: reread, identity: examIdentity }),
    ).resolves.toBeNull();
  });

  it("keeps what the job pays when the same notice is read again, and forgets it once the notice changes", async () => {
    const source = await sourceFixture();
    const sourceId = source.id;
    const exam = await identity();
    const read = content({ questions: 120, sourceHash: "first", sourceId });

    const pay = {
      checkedAt: "2026-09-26T12:00:00.000Z",
      documents: { [sourceId]: "first" },
      jobs: [
        {
          job: null,
          stated: {
            amount: 14_990.41,
            citation: { passage: "REMUNERAÇÃO: R$ 14.990,41", sourceId },
            currency: "BRL",
            per: "month" as const,
          },
        },
      ],
    };

    const save = (next: BlueprintContent) =>
      saveExamBlueprint({ content: next, identity: exam, provenance: PROVENANCE, sourceId });

    await save({ ...read, edition: { ...read.edition, pay } });

    const same = await save(content({ questions: 110, sourceHash: "first", sourceId }));

    expect(examEditionSchema.parse(same.blueprint.edition).pay).toStrictEqual(pay);

    const changed = await save(content({ questions: 110, sourceHash: "second", sourceId }));

    expect(examEditionSchema.parse(changed.blueprint.edition).pay).toBeUndefined();
  });

  it("keeps a blueprint read from private material private, in its owner's key space", async () => {
    const [source, owner] = await Promise.all([sourceFixture({ language: "pt" }), userFixture()]);

    const examIdentity = await identity({
      board: null,
      name: "Bioquímica prova 2",
      ownerId: owner.id,
      role: null,
    });

    const saved = await saveExamBlueprint({
      content: content({ questions: 10, sourceHash: source.contentHash, sourceId: source.id }),
      identity: examIdentity,
      provenance: PROVENANCE,
      sourceId: source.id,
    });

    expect(saved.blueprint).toMatchObject({
      identityKey: `private:${owner.id}:BR:bioquimica-prova-2`,
      ownerId: owner.id,
      visibility: "private",
    });
  });

  it("saves a notice read from an upload merged into a shared copy meanwhile as that copy", async () => {
    const owner = await userFixture();
    const { shared, upload } = await uploadWithSharedCopyFixture(owner.id);
    const examIdentity = await identity({ board: null, ownerId: owner.id, role: null });

    const read = (questions: number) => ({
      content: content({ questions, sourceHash: upload.contentHash, sourceId: upload.id }),
      identity: examIdentity,
      notice: { message: "A prova agora tem mais itens.", provenance: PROVENANCE },
      provenance: PROVENANCE,
      sourceId: upload.id,
    });

    await mergeIntoSharedCopy(upload);

    const created = await saveExamBlueprint(read(10));
    const updated = await saveExamBlueprint(read(20));

    expect([created.blueprint.sourceId, updated.blueprint.sourceId]).toStrictEqual([
      shared.id,
      shared.id,
    ]);

    await expect(
      db.query.sourceChangeNotices
        .findFirst({ where: { id: updated.noticeId ?? "" } })
        .then(foundRow),
    ).resolves.toMatchObject({ sourceId: shared.id });
  });

  it("deletes a blueprint read from private material with its owner, never a shared one", async () => {
    const [source, owner] = await Promise.all([sourceFixture({ language: "pt" }), userFixture()]);
    const name = `Bioquímica prova ${randomUUID()}`;

    const save = async (ownerId: string | null) =>
      saveExamBlueprint({
        content: content({ questions: 10, sourceHash: source.contentHash, sourceId: source.id }),
        identity: await identity({ name, ownerId }),
        provenance: PROVENANCE,
        sourceId: source.id,
      });

    const [own, shared] = await Promise.all([save(owner.id), save(null)]);

    expect(shared.blueprint).toMatchObject({ ownerId: null, visibility: "public" });

    await goalFixture({ examBlueprintId: shared.blueprint.id, kind: "exam", userId: owner.id });
    await db.delete(tables.users).where(eq(tables.users.id, owner.id));

    await expect(
      db.query.examBlueprints.findFirst({ where: { id: own.blueprint.id } }),
    ).resolves.toBeUndefined();

    await expect(
      db.query.examBlueprints.findFirst({ where: { id: shared.blueprint.id } }),
    ).resolves.toBeDefined();
  });
});

describe(findNoticeReading, () => {
  const checkedAt = "2026-10-09T00:00:00.000Z";

  it("reads a notice once, whatever instructions read it, and again only for a changed or newer document", async () => {
    const [source, next] = await Promise.all([
      sourceFixture({ language: "pt" }),
      sourceFixture({ language: "pt" }),
    ]);

    const examIdentity = await identity();
    const read = content({ questions: 80, sourceHash: source.contentHash, sourceId: source.id });

    await saveExamBlueprint({
      content: { ...read, edition: { ...read.edition, check: { checkedAt, problems: [] } } },
      identity: examIdentity,
      provenance: { ...PROVENANCE, promptVersion: "older-instructions" },
      sourceId: source.id,
    });

    const reading = await findNoticeReading({ identity: examIdentity, sourceId: source.id });

    expect(reading).toMatchObject({ problems: [], read: true });

    expect(reading.confirmed?.subjects.map(({ name }) => name)).toStrictEqual(
      read.structure.subjects.map(({ name }) => name),
    );

    await expect(
      findNoticeReading({ identity: examIdentity, sourceId: next.id }),
    ).resolves.toStrictEqual({ confirmed: null, problems: [], read: false });

    await db
      .update(tables.sources)
      .set({ contentHash: `corrected-${randomUUID()}` })
      .where(eq(tables.sources.id, source.id));

    await expect(
      findNoticeReading({ identity: examIdentity, sourceId: source.id }),
    ).resolves.toStrictEqual({ confirmed: null, problems: [], read: false });
  });

  it("keeps a read notice read when its check found something left out, with what it found and not a heading it holds", async () => {
    const source = await sourceFixture({ language: "pt" });
    const examIdentity = await identity();
    const read = content({ questions: 80, sourceHash: source.contentHash, sourceId: source.id });

    const problems = [
      {
        citation: { passage: "bem como Estatuto da Advocacia e da OAB", sourceId: source.id },
        kind: "missingSubject" as const,
        name: "Estatuto da Advocacia e da OAB",
      },
    ];

    const heading = {
      citation: { passage: "Direito Penal - 1. Código Penal", sourceId: source.id },
      kind: "missingSubject" as const,
      name: "Direito Penal",
    };

    const structure = {
      ...read.structure,
      subjects: read.structure.subjects.map((subject) => ({
        ...subject,
        topicGroups: [{ name: "Direito Penal", topics: ["Direitos fundamentais"] }],
      })),
    };

    await saveExamBlueprint({
      content: {
        ...read,
        edition: { ...read.edition, check: { checkedAt, problems: [...problems, heading] } },
        structure,
      },
      identity: examIdentity,
      provenance: PROVENANCE,
      sourceId: source.id,
    });

    await expect(
      findNoticeReading({ identity: examIdentity, sourceId: source.id }),
    ).resolves.toMatchObject({ problems, read: true });
  });

  it("never reads a learner's own material again", async () => {
    const [user, source] = await Promise.all([userFixture(), sourceFixture({ language: "pt" })]);
    const examIdentity = await identity({ ownerId: user.id });

    await saveExamBlueprint({
      content: content({ questions: 10, sourceHash: source.contentHash, sourceId: source.id }),
      identity: examIdentity,
      provenance: PROVENANCE,
      sourceId: source.id,
    });

    await expect(
      findNoticeReading({ identity: examIdentity, sourceId: source.id }),
    ).resolves.toMatchObject({ problems: [], read: true });
  });
});
