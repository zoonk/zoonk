import { describe, expect, it } from "vitest";
import { toExamDays } from "../../exams/_utils/exam-edition-days";
import { findChosenOptions } from "../../exams/choices/choice-groups";
import { blueprintStructure } from "./_test-utils/exam-structure";
import { type BlueprintContent } from "./blueprint-contract";
import { mergeBlueprintContent } from "./blueprint-diff";

const OLD_CITATION = { passage: "A prova terá 50 questões.", sourceId: "source-1" };
const NEW_CITATION = { passage: "A prova terá 60 questões.", sourceId: "source-2" };

function content(overrides: Partial<BlueprintContent> = {}): BlueprintContent {
  return {
    edition: {
      check: null,
      citations: [],
      dates: [
        {
          citation: OLD_CITATION,
          date: "2026-11-08",
          kind: "exam",
          label: "Prova",
          startTime: null,
        },
      ],
      noticeUrl: "https://example.gov.br/edital.pdf",
      questionCount: 50,
      sourceHash: "hash-1",
      timeZone: null,
      year: 2026,
    },
    structure: {
      formats: [
        {
          citation: OLD_CITATION,
          description: "Certo ou errado",
          kind: "trueFalse",
          options: null,
        },
      ],
      mock: null,
      rules: [{ citation: OLD_CITATION, text: "Uma resposta errada anula uma certa." }],
      subjects: [
        { citation: OLD_CITATION, name: "Direito", questions: 50, topics: ["Leis"], weight: null },
      ],
    },
    topicFrequency: [],
    ...overrides,
  };
}

function withTopics(name: string, topics: string[]) {
  return { citation: OLD_CITATION, name, questions: null, topics, weight: null };
}

function ranked(name: string, topic: string) {
  return {
    basis: "questões de 2020 a 2025",
    board: "Cebraspe",
    name,
    source: { title: null, url: "https://example.com/assuntos" },
    topics: [{ appearances: 9, level: "high" as const, topic }],
  };
}

describe(mergeBlueprintContent, () => {
  it("keeps the passed sitting's day a later notice replaces, which plans estimated theirs from", () => {
    const current = content();

    const next = content({
      edition: {
        ...current.edition,
        dates: current.edition.dates.map((day) => ({ ...day, date: "2027-03-14" })),
        year: 2027,
      },
    });

    const { content: merged } = mergeBlueprintContent({ current, next });

    expect(merged.edition.dates.map((day) => day.date)).toStrictEqual(["2027-03-14"]);

    expect(merged.edition.expectedFrom?.earlier?.map((day) => day.date)).toStrictEqual([
      "2026-11-08",
    ]);
  });

  it("keeps whether candidates sit one date with the exam dates the merge keeps", () => {
    const testDates = (oneDatePerCandidate: boolean) => {
      const base = content();

      return content({
        edition: {
          ...base.edition,
          dates: ["2027-01-15", "2027-01-16", "2027-01-21"].map((date) => ({
            citation: OLD_CITATION,
            date,
            kind: "exam" as const,
            label: "MCAT",
            startTime: null,
          })),
          oneDatePerCandidate,
        },
      });
    };

    const deadlineOnly = content({
      edition: {
        ...content().edition,
        dates: [
          {
            citation: NEW_CITATION,
            date: "2027-01-05",
            kind: "registrationEnd",
            label: "Deadline",
            startTime: null,
          },
        ],
        oneDatePerCandidate: false,
      },
    });

    const confirmed = testDates(true);
    const kept = mergeBlueprintContent({ current: confirmed, next: deadlineOnly });
    const corrected = mergeBlueprintContent({ current: testDates(false), next: confirmed });

    const provisional = content({
      edition: {
        ...deadlineOnly.edition,
        dates: [],
        expectedFrom: {
          dates: [{ ...confirmed.edition.dates[0]!, citation: NEW_CITATION, date: "2027-02-12" }],
        },
        sourceHash: "hash-2",
      },
    });

    const updated = mergeBlueprintContent({ current: confirmed, next: provisional });

    const estimates = content({
      edition: {
        ...confirmed.edition,
        dates: [],
        expectedFrom: { dates: confirmed.edition.dates },
      },
    });

    const estimated = mergeBlueprintContent({ current: deadlineOnly, next: estimates });
    const retained = mergeBlueprintContent({ current: estimated.content, next: provisional });

    expect(kept.content.edition.oneDatePerCandidate).toBe(true);
    expect(estimated.content.edition.oneDatePerCandidate).toBe(true);
    expect(retained.content.edition.oneDatePerCandidate).toBe(true);
    expect(corrected.content.edition.oneDatePerCandidate).toBe(true);

    expect(
      toExamDays({ ...updated.content.edition, sittingDays: 1 }).map((day) => day.sitting),
    ).toStrictEqual([0, 1, 2]);
  });

  it("reports nothing when only the passages differ", () => {
    const current = content();

    const next = content({
      structure: {
        ...current.structure,
        subjects: [
          {
            citation: NEW_CITATION,
            name: "Direito",
            questions: 50,
            topics: ["Leis"],
            weight: null,
          },
        ],
      },
    });

    expect(mergeBlueprintContent({ current, next }).changes).toStrictEqual([]);
  });

  it("updates only what changed and lists it without citations", () => {
    const current = content();

    const next = content({
      edition: { ...current.edition, questionCount: 60, sourceHash: "hash-2" },
      structure: {
        ...current.structure,
        subjects: [
          {
            citation: NEW_CITATION,
            name: "Direito",
            questions: 60,
            topics: ["Leis"],
            weight: null,
          },
        ],
      },
    });

    const merged = mergeBlueprintContent({ current, next });

    expect(merged.changes).toStrictEqual([
      {
        after: [{ name: "Direito", questions: 60, topics: ["Leis"], weight: null }],
        before: [{ name: "Direito", questions: 50, topics: ["Leis"], weight: null }],
        field: "subjects",
      },
      { after: 60, before: 50, field: "edition.questionCount" },
    ]);

    expect(merged.content.edition.questionCount).toBe(60);
    expect(merged.content.edition.sourceHash).toBe("hash-2");
    expect(merged.content.structure.rules).toBe(current.structure.rules);
    expect(merged.content.structure.subjects[0]?.citation).toStrictEqual(NEW_CITATION);
  });

  it("keeps what the new reading left empty instead of deleting it", () => {
    const current = content();

    const next = content({
      edition: { ...current.edition, dates: [], questionCount: null },
      structure: blueprintStructure(),
    });

    const merged = mergeBlueprintContent({ current, next });

    expect(merged.changes).toStrictEqual([]);
    expect(merged.content.structure.subjects).toBe(current.structure.subjects);
    expect(merged.content.edition.dates).toBe(current.edition.dates);
    expect(merged.content.edition.questionCount).toBe(50);
  });

  it("keeps the subjects when the new reading doesn't say what the objective test asks", () => {
    const current = content();
    const test = { ...withTopics("Prova objetiva", []), questions: 60 };
    const next = content({ structure: { ...current.structure, subjects: [test] } });

    expect(mergeBlueprintContent({ current, next }).content.structure.subjects).toStrictEqual(
      current.structure.subjects,
    );
  });

  it("keeps the exam days and basis a lookup found when a reading of the same edition states none", () => {
    const basis = { checkedAt: "2026-11-01T00:00:00.000Z", dates: [] };
    const current = content({ edition: { ...content().edition, expectedFrom: basis } });

    const registration = {
      ...current.edition.dates[0]!,
      date: "2026-05-20",
      kind: "registrationEnd" as const,
    };

    const sameEdition = content({
      edition: { ...current.edition, dates: [registration], expectedFrom: undefined },
    });

    const merged = mergeBlueprintContent({ current, next: sameEdition }).content.edition;

    expect(merged.dates.map((date) => [date.date, date.kind])).toStrictEqual([
      ["2026-05-20", "registrationEnd"],
      ["2026-11-08", "exam"],
    ]);

    expect(merged.expectedFrom).toBe(basis);

    const nextEdition = content({ edition: { ...sameEdition.edition, year: 2027 } });

    expect(
      mergeBlueprintContent({ current, next: nextEdition }).content.edition.dates.map(
        (date) => date.kind,
      ),
    ).toStrictEqual(["registrationEnd"]);
  });

  it("stores the language a new reading says the exam tests, and keeps it when a later one misses it", () => {
    const testedLanguage = { citation: NEW_CITATION, language: "en" };
    const unread = content();
    const read = content({ structure: { ...unread.structure, testedLanguage } });

    const first = mergeBlueprintContent({ current: unread, next: read });
    const again = mergeBlueprintContent({ current: first.content, next: unread });

    expect([first.changes, again.changes]).toStrictEqual([[], []]);
    expect(first.content.structure.testedLanguage).toStrictEqual(testedLanguage);
    expect(again.content.structure.testedLanguage).toStrictEqual(testedLanguage);
  });

  it("asks again for the subjects' counts a lookup didn't give once a reading changes the subjects", () => {
    const found = {
      checkedAt: "2026-10-01T00:00:00.000Z",
      edition: "47º Exame",
      source: { title: null, url: "https://example.com/distribuicao" },
      subjects: [{ name: "Direito", questions: 50 }],
    };

    const notFound = {
      checkedAt: "2026-10-01T00:00:00.000Z",
      edition: null,
      source: null,
      subjects: [],
    };

    const ethics = {
      citation: NEW_CITATION,
      name: "Ética Profissional",
      questions: null,
      topics: [],
      weight: null,
    };

    const withLookup = (pastQuestions: typeof found | typeof notFound) =>
      content({ structure: { ...content().structure, pastQuestions } });

    const next = content({
      structure: { ...content().structure, subjects: [...content().structure.subjects, ethics] },
    });

    expect(
      mergeBlueprintContent({ current: withLookup(notFound), next }).content.structure
        .pastQuestions,
    ).toBeUndefined();

    expect(
      mergeBlueprintContent({ current: withLookup(found), next }).content.structure.pastQuestions,
    ).toBeUndefined();

    const everySubject = {
      ...found,
      subjects: [...found.subjects, { name: "Ética Profissional", questions: 8 }],
    };

    expect(
      mergeBlueprintContent({ current: withLookup(everySubject), next }).content.structure
        .pastQuestions,
    ).toStrictEqual(everySubject);

    expect(
      mergeBlueprintContent({ current: withLookup(notFound), next: content() }).content.structure
        .pastQuestions,
    ).toStrictEqual(notFound);
  });

  it("forgets the past-paper research of a subject whose topics changed, keeping the others'", () => {
    const current = content({
      structure: {
        ...content().structure,
        pastQuestions: {
          board: "Cebraspe",
          checkedAt: "2026-10-01T00:00:00.000Z",
          edition: "2024",
          source: { title: null, url: "https://example.com/distribuicao" },
          subjects: [
            { name: "Direito", questions: 30 },
            { name: "Ética", questions: 20 },
          ],
        },
        pastTopicFrequency: {
          checkedAt: "2026-10-01T00:00:00.000Z",
          subjects: [ranked("Direito", "Leis"), ranked("Ética", "Deveres")],
        },
        subjects: [withTopics("Direito", ["Leis"]), withTopics("Ética", ["Deveres"])],
      },
    });

    const next = content({
      structure: {
        ...content().structure,
        subjects: [withTopics("Direito", ["Leis", "Controle"]), withTopics("Ética", ["Deveres"])],
      },
    });

    const merged = mergeBlueprintContent({ current, next }).content.structure;

    expect(merged.pastQuestions).toBeUndefined();

    expect(merged.pastTopicFrequency).toStrictEqual({
      checkedAt: null,
      subjects: [ranked("Ética", "Deveres")],
    });
  });

  it("keeps a subject's past-paper research when a new reading lists the same topics in another order", () => {
    const current = content({
      structure: {
        ...content().structure,
        pastTopicFrequency: {
          checkedAt: "2026-10-01T00:00:00.000Z",
          subjects: [ranked("Direito", "Leis")],
        },
        subjects: [withTopics("Direito", ["1 Leis", "2 Controle"])],
      },
    });

    const next = content({
      structure: {
        ...content().structure,
        subjects: [withTopics("Direito", ["1 Controle", "2 Leis", "3 Leis"])],
      },
    });

    expect(
      mergeBlueprintContent({ current, next }).content.structure.pastTopicFrequency,
    ).toStrictEqual(current.structure.pastTopicFrequency);
  });

  it("takes a new reading's subjects and formats as it states them, what it leaves out included", () => {
    const current = content({
      structure: {
        ...content().structure,
        formats: [
          { citation: OLD_CITATION, description: "Cinco", kind: "multipleChoice", options: 5 },
        ],
        subjects: [
          {
            citation: OLD_CITATION,
            group: "Conhecimentos básicos (P1)",
            name: "Linguagens",
            questions: 45,
            topics: ["Leis"],
            weight: 0.25,
          },
          { citation: OLD_CITATION, name: "Redação", questions: null, topics: [], weight: null },
        ],
      },
    });

    const reading = {
      formats: [
        {
          citation: NEW_CITATION,
          description: "Objetivas",
          kind: "multipleChoice" as const,
          options: null,
        },
      ],
      subjects: [
        {
          citation: NEW_CITATION,
          group: null,
          name: "Linguagens, Códigos e suas Tecnologias",
          questions: null,
          topics: ["Leis"],
          weight: null,
        },
        { citation: NEW_CITATION, name: "Ética", questions: null, topics: [], weight: null },
      ],
    };

    const merged = mergeBlueprintContent({
      current,
      next: content({ structure: { ...content().structure, ...reading } }),
    });

    expect(merged.content.structure).toMatchObject(reading);
    expect(merged.changes.map((change) => change.field)).toStrictEqual(["subjects", "formats"]);
  });

  it("keeps a choice's take-two count when a re-read lists the same subjects", () => {
    const current = content({
      structure: {
        ...content().structure,
        choiceGroups: [{ name: "Módulos", take: 2 }],
        subjects: [
          { ...withTopics("Administración", ["Gestión"]), choiceGroup: "Módulos" },
          { ...withTopics("Aritmética", ["Fracciones"]), choiceGroup: "Módulos" },
          { ...withTopics("Biología", ["Células"]), choiceGroup: "Módulos" },
        ],
      },
    });

    const reread = content({ structure: { ...current.structure, choiceGroups: undefined } });

    for (const next of [current, reread]) {
      const merged = mergeBlueprintContent({ current, next }).content;

      expect(merged.structure.choiceGroups).toStrictEqual([{ name: "Módulos", take: 2 }]);

      expect(
        findChosenOptions({
          choice: { group: "Módulos", subjects: ["Administración", "Aritmética"] },
          structure: merged.structure,
        })?.map((subject) => subject.name),
      ).toStrictEqual(["Administración", "Aritmética"]);
    }
  });

  it("keeps a choice's fixed picks when a re-read of the same options misses them", () => {
    const fixed = { fixedPicks: [["Premedicina"]], name: "Módulos", take: 2 };

    const current = content({
      structure: {
        ...content().structure,
        choiceGroups: [fixed],
        subjects: [
          { ...withTopics("Biología", ["Células"]), choiceGroup: "Módulos" },
          { ...withTopics("Derecho", ["Contratos"]), choiceGroup: "Módulos" },
          { ...withTopics("Premedicina", ["Anatomía"]), choiceGroup: "Módulos" },
        ],
      },
    });

    for (const choiceGroups of [undefined, [{ name: "Módulos", take: 2 }]]) {
      const merged = mergeBlueprintContent({
        current,
        next: content({ structure: { ...current.structure, choiceGroups } }),
      });

      expect(merged.content.structure.choiceGroups).toStrictEqual([fixed]);
      expect(merged.changes.map((change) => change.field)).not.toContain("choiceGroups");
    }

    const both = { ...fixed, fixedPicks: [["Premedicina"], ["Biología", "Derecho"]] };

    const partial = mergeBlueprintContent({
      current: content({ structure: { ...current.structure, choiceGroups: [both] } }),
      next: content({ structure: { ...current.structure, choiceGroups: [fixed] } }),
    });

    expect(partial.content.structure.choiceGroups?.[0]?.fixedPicks).toStrictEqual([
      ["Premedicina"],
      ["Biología", "Derecho"],
    ]);
  });

  it("takes a re-read's choice counts with the subjects it changes, or with a count it restates", () => {
    const subjects = [
      { ...withTopics("Física", ["Cinemática"]), choiceGroup: "Optativas" },
      { ...withTopics("Química", ["Enlaces"]), choiceGroup: "Optativas" },
      { ...withTopics("Dibujo", ["Perspectiva"]), choiceGroup: "Optativas" },
    ];

    const current = content({
      structure: {
        ...content().structure,
        choiceGroups: [{ name: "Optativas", take: 2 }],
        subjects,
      },
    });

    const newSubjects = content({
      structure: { ...current.structure, choiceGroups: undefined, subjects: subjects.slice(0, 2) },
    });

    const newCount = content({
      structure: { ...current.structure, choiceGroups: [{ name: "Optativas", take: 3 }] },
    });

    expect(
      mergeBlueprintContent({ current, next: newSubjects }).content.structure.choiceGroups,
    ).toBeUndefined();

    const recounted = mergeBlueprintContent({ current, next: newCount });

    expect(recounted.content.structure.choiceGroups).toStrictEqual([
      { name: "Optativas", take: 3 },
    ]);

    expect(recounted.changes.map((change) => change.field)).toStrictEqual(["choiceGroups"]);
  });

  it("keeps the count a re-read misses for a choice whose options stay the same", () => {
    const current = content({
      structure: {
        ...content().structure,
        choiceGroups: [
          { name: "Módulos", take: 2 },
          { name: "Laboratorios", take: 2 },
        ],
        subjects: [
          { ...withTopics("Administración", ["Gestión"]), choiceGroup: "Módulos" },
          { ...withTopics("Aritmética", ["Fracciones"]), choiceGroup: "Módulos" },
          { ...withTopics("Biología", ["Células"]), choiceGroup: "Módulos" },
          { ...withTopics("Óptica", ["Lentes"]), choiceGroup: "Laboratorios" },
          { ...withTopics("Circuitos", ["Ohm"]), choiceGroup: "Laboratorios" },
          { ...withTopics("Titulación", ["Ácidos"]), choiceGroup: "Laboratorios" },
        ],
      },
    });

    const missedOne = content({
      structure: { ...current.structure, choiceGroups: [{ name: "Laboratorios", take: 2 }] },
    });

    const newTopics = content({
      structure: {
        ...current.structure,
        choiceGroups: undefined,
        subjects: current.structure.subjects.map((subject) =>
          subject.name === "Biología" ? { ...subject, topics: ["Genética"] } : subject,
        ),
      },
    });

    const reordered = content({
      structure: {
        ...current.structure,
        choiceGroups: current.structure.choiceGroups?.toReversed(),
      },
    });

    for (const next of [missedOne, newTopics, reordered]) {
      const merged = mergeBlueprintContent({ current, next });

      expect(merged.content.structure.choiceGroups).toStrictEqual(current.structure.choiceGroups);
      expect(merged.changes.map((change) => change.field)).not.toContain("choiceGroups");
    }
  });

  it("compares stored JSON regardless of key order", () => {
    const current = content();

    const reordered = current.structure.subjects.map(
      (subject) => Object.fromEntries(Object.entries(subject).toReversed()) as typeof subject,
    );

    const merged = mergeBlueprintContent({
      current: content({ structure: { ...current.structure, subjects: reordered } }),
      next: current,
    });

    expect(merged.changes).toStrictEqual([]);
  });
});
