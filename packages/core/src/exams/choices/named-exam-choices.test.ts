import { DISCIPLINE, FE_STRUCTURE, MECHANICAL } from "@zoonk/testing/fixtures/sources";
import { describe, expect, it } from "vitest";
import { blueprintStructure, subject } from "../../library/exams/_test-utils/exam-structure";
import { type ExamStructure, examStructureSchema } from "../../library/exams/blueprint-contract";
import reading from "./_test-utils/cgu-2026-structure.json";
import { BIOLOGY, CHEMISTRY, EXANI_STRUCTURE, MODULES } from "./_test-utils/choice-blueprint";
import { findNamedChoices } from "./named-exam-choices";

const CGU = examStructureSchema.parse(reading);
const SPECIALTY = "Especialidade";
const AUDIT = "Auditoria";
const SOFTWARE = "Tecnologia da Informação – Desenvolvimento de Sistemas";

const FOREIGN = "Língua Estrangeira";

const ENEM: ExamStructure = blueprintStructure({
  subjects: [
    subject("Linguagens, Códigos e suas Tecnologias", { questions: 5 }),
    subject("Língua Inglesa", { choiceGroup: FOREIGN, questions: 5, shortName: "Inglês" }),
    subject("Língua Espanhola", { choiceGroup: FOREIGN, questions: 5, shortName: "Espanhol" }),
  ],
});

function named(details: object, structure: ExamStructure = CGU) {
  return findNamedChoices({
    goal: { details },
    picks: { examChoices: [], examSubjects: [] },
    structure,
  });
}

function read(position: string) {
  return { positionFromReading: position, targetPosition: position };
}

describe(findNamedChoices, () => {
  it("picks the one option the reading's position names in full", () => {
    expect(named(read("Auditor de TI, desenvolvimento de sistemas"))).toStrictEqual([
      { group: SPECIALTY, subjects: [SOFTWARE] },
    ]);

    expect(named(read("Auditor Federal – Auditoria"))).toStrictEqual([
      { group: SPECIALTY, subjects: [AUDIT] },
    ]);
  });

  it("picks from a typed answer only when it is an option's whole name", () => {
    expect(named({ targetPosition: "Desenvolvimento de Sistemas" })).toStrictEqual([
      { group: SPECIALTY, subjects: [SOFTWARE] },
    ]);

    expect(named({ targetNote: "desenvolvimento de sistemas." })).toStrictEqual([
      { group: SPECIALTY, subjects: [SOFTWARE] },
    ]);

    expect(
      named({ followUps: [{ answer: "Inglês", question: "Qual idioma?" }] }, ENEM),
    ).toStrictEqual([{ group: FOREIGN, subjects: ["Língua Inglesa"] }]);
  });

  it("picks the modules only when the learner names as many as candidates take", () => {
    const exani = examStructureSchema.parse(EXANI_STRUCTURE);

    expect(
      named(
        {
          followUps: [
            { answer: "Biología", question: "¿Qué módulos?" },
            { answer: "Química", question: "¿Y el otro?" },
          ],
        },
        exani,
      ),
    ).toStrictEqual([{ group: MODULES, subjects: [BIOLOGY, CHEMISTRY] }]);

    expect(
      named({ followUps: [{ answer: "Biología", question: "¿Qué módulos?" }] }, exani),
    ).toStrictEqual([]);

    expect(
      named({ followUps: [{ answer: "Premedicina", question: "¿Qué módulos?" }] }, exani),
    ).toStrictEqual([{ group: MODULES, subjects: ["Premedicina"] }]);
  });

  it("picks electives when the learner names any number of them that candidates may take", () => {
    const electives = "Przedmioty dodatkowe";
    const options = ["Biologia", "Chemia", "Fizyka", "Geografia"];

    const matura: ExamStructure = {
      ...ENEM,
      choiceGroups: [{ fewest: 1, name: electives, take: 3 }],
      subjects: [
        subject("Matematyka", { questions: 5 }),
        ...options.map((name) => subject(name, { choiceGroup: electives, questions: 5 })),
      ],
    };

    const answer = (text: string) =>
      named({ followUps: [{ answer: text, question: "?" }] }, matura);

    expect(answer("Biologia")).toStrictEqual([{ group: electives, subjects: ["Biologia"] }]);

    expect(
      named(
        {
          followUps: [
            { answer: "Biologia", question: "Które przedmioty?" },
            { answer: "Chemia", question: "A drugi?" },
          ],
        },
        matura,
      ),
    ).toStrictEqual([{ group: electives, subjects: ["Biologia", "Chemia"] }]);

    const allFit = { ...matura, subjects: matura.subjects.slice(0, 4) };

    expect(named({ followUps: [{ answer: "Chemia", question: "?" }] }, allFit)).toStrictEqual([
      { group: electives, subjects: ["Chemia"] },
    ]);
  });

  it("picks only the option an answer names in full, not another choice's by its short name", () => {
    const foreign = "Język obcy";
    const electives = "Przedmioty dodatkowe";

    const matura: ExamStructure = {
      ...ENEM,
      choiceGroups: [{ fewest: 1, name: electives, take: 2 }],
      subjects: [
        subject("Język angielski", { choiceGroup: foreign, questions: 5 }),
        subject("Język łaciński", { choiceGroup: foreign, questions: 5 }),
        subject("Język łaciński i kultura antyczna", {
          choiceGroup: electives,
          questions: 5,
          shortName: "Język łaciński",
        }),
        subject("Biologia", { choiceGroup: electives, questions: 5 }),
        subject("Chemia", { choiceGroup: electives, questions: 5 }),
      ],
    };

    expect(
      named({ followUps: [{ answer: "Język łaciński", question: "?" }] }, matura),
    ).toStrictEqual([{ group: foreign, subjects: ["Język łaciński"] }]);
  });

  it("picks nothing for a choice candidates may take none of when the learner names no option", () => {
    const electives = "Electives";

    const exam: ExamStructure = {
      ...ENEM,
      choiceGroups: [{ fewest: 0, name: electives, take: 2 }],
      subjects: [
        subject("Russian", { questions: 5 }),
        subject("Biology", { choiceGroup: electives, questions: 5 }),
        subject("Physics", { choiceGroup: electives, questions: 5 }),
      ],
    };

    expect(named({ followUps: [{ answer: "Russian", question: "?" }] }, exam)).toStrictEqual([]);
  });

  it("asks when a typed answer says more than an option, such as a refusal or a doubt", () => {
    expect(named({ targetPosition: "Ainda não sei, mas não quero Auditoria" })).toStrictEqual([]);
    expect(named({ targetPosition: "Possivelmente Auditoria" })).toStrictEqual([]);
    expect(named({ targetNote: "vou fazer a de Desenvolvimento de Sistemas" })).toStrictEqual([]);

    expect(
      named({ followUps: [{ answer: "Auditoria, eu acho", question: "Qual área?" }] }),
    ).toStrictEqual([]);
  });

  it("reads a position the learner edited on the understood screen as typed", () => {
    expect(
      named({ positionFromReading: "Auditor Federal", targetPosition: "Possivelmente Auditoria" }),
    ).toStrictEqual([]);
  });

  it("asks when only a word of an option, or one the options share, is said", () => {
    expect(named(read("preciso estudar os dados do edital"))).toStrictEqual([]);
    expect(named(read("Auditor de TI, desenvolvimento"))).toStrictEqual([]);
    expect(named(read("Analista de Tecnologia da Informação"))).toStrictEqual([]);
    expect(named({ followUps: [{ answer: "de", question: "Qual área?" }] })).toStrictEqual([]);
  });

  it("asks when the learner's words name two options", () => {
    expect(named(read("Auditoria ou Desenvolvimento de Sistemas"))).toStrictEqual([]);
  });

  it("leaves a picked choice and one the learner answered, even with Decide later", () => {
    const details = { targetPosition: "Desenvolvimento de Sistemas" };

    expect(
      findNamedChoices({
        goal: { details },
        picks: { examChoices: [{ group: SPECIALTY, subjects: [AUDIT] }], examSubjects: [] },
        structure: CGU,
      }),
    ).toStrictEqual([]);

    expect(named({ ...details, answered: ["examChoice"] })).toStrictEqual([]);
  });

  it("takes the exam option the reading recorded, even after Decide later when the choice is the whole exam", () => {
    expect(named({ examOption: "mechanical" }, FE_STRUCTURE)).toStrictEqual([
      { group: DISCIPLINE, subjects: [MECHANICAL] },
    ]);

    expect(
      named({ answered: ["examChoice"], examOption: "Mechanical" }, FE_STRUCTURE),
    ).toStrictEqual([{ group: DISCIPLINE, subjects: [MECHANICAL] }]);

    expect(named({ answered: ["examChoice"], examOption: "Inglês" }, ENEM)).toStrictEqual([]);
  });

  it("never replaces a removed choice with an earlier answer about the target position", () => {
    expect(
      findNamedChoices({
        goal: { details: { targetPosition: "Desenvolvimento de Sistemas" } },
        picks: {
          examChoices: [{ group: SPECIALTY, subjects: ["Controle Interno"] }],
          examSubjects: [],
        },
        structure: CGU,
      }),
    ).toStrictEqual([]);
  });
});
