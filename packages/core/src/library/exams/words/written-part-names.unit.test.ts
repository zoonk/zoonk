import { describe, expect, it } from "vitest";
import { listDayOptions } from "../../../exams/mocks/mock-day-options";
import { scoreWrittenParts } from "../../../exams/scoring/written-points";
import { getExamFormat } from "../../../exams/view/_utils/exam-format";
import { toExamOutline } from "../../curriculum/exam-curriculum-outline";
import {
  OWN_NAME,
  PAPER,
  PAPER_WORDS,
  SHARED_PAPER,
  WRITTEN_PART,
  WRITTEN_PASSAGE,
  WRITTEN_TASK,
} from "./_test-utils/shared-paper";
import { type ExamText } from "./exam-text";
import { changedWordingProblems } from "./exam-word-problems";
import { fillOfficialWords, listExamWords, localizeExam, missingExamWords } from "./exam-words";
import { toWrittenPartText } from "./written-part-word";

const WORDS = { ...PAPER_WORDS, [WRITTEN_PART]: OWN_NAME };
const exam = localizeExam(SHARED_PAPER, WORDS);

const TJPB = "Prova Objetiva e Prova Discursiva";

function withWrittenTest(paper: string): ExamText {
  const { mock, subjects } = SHARED_PAPER.structure;

  return {
    ...SHARED_PAPER,
    structure: {
      ...SHARED_PAPER.structure,
      mock: mock && {
        ...mock,
        scoring: {
          ...mock.scoring,
          parts: ["Prova Objetiva", "Prova Discursiva"].map((name, index) => ({
            citation: { passage: "", sourceId: "notice" },
            maxPoints: index === 0 ? 60 : 40,
            minimum: null,
            name,
            qualifying: false,
            questions: null,
          })),
        },
        sections: mock.sections.map((section) => ({ ...section, name: paper })),
      },
      subjects: [
        ...subjects,
        {
          citation: { passage: "", sourceId: "notice" },
          group: null,
          name: "Prova Discursiva",
          questions: null,
          topics: [],
          weight: null,
        },
      ],
    },
  };
}

describe("a written part that shares its paper's name", () => {
  it("is asked for a name of its own by what the documents say of it, and the paper isn't", () => {
    const list = listExamWords(SHARED_PAPER);

    expect(list).toContainEqual({
      asks: [WRITTEN_PASSAGE, WRITTEN_TASK],
      kind: "writtenPart",
      text: WRITTEN_PART,
    });

    expect(list.find(({ text }) => text === PAPER)).not.toHaveProperty("asks");
  });

  it("has its own name in the plan and the mocks, and on the exam day without adding a second clock", () => {
    const { structure } = exam;

    expect(toExamOutline({ ...exam, officialRole: null }).writtenTasks).toMatchObject([
      { section: OWN_NAME },
    ]);

    const options = listDayOptions({
      listening: new Set(),
      pace: null,
      speaking: false,
      structure,
      subjects: structure.subjects,
      typed: [],
      unpicked: [],
    });

    expect(options.find(({ kind }) => kind === "full")).toMatchObject({
      minutes: 235,
      sections: [
        { kind: "objective", minutes: 235, name: "Exam Paper", questions: 20 },
        { kind: "written", minutes: null, name: OWN_NAME, questions: 6 },
      ],
      written: [OWN_NAME],
    });

    expect(options.find(({ kind }) => kind === "written")).toMatchObject({ written: [OWN_NAME] });

    expect(getExamFormat({ days: [], structure })).toMatchObject([
      {
        minutes: 235,
        parts: [
          { name: "Exam Paper", questions: 20 },
          { name: OWN_NAME, written: true },
        ],
      },
    ]);
  });

  it("is still scored by the rule the documents give its paper", () => {
    expect(
      scoreWrittenParts({ rangeForTask: () => null, structure: exam.structure }),
    ).toMatchObject([{ max: 22, minimum: { unit: "points", value: 8 }, name: OWN_NAME }]);
  });

  it("keeps its paper's minimum when the final score names it on its own", () => {
    const { mock } = exam.structure;

    const structure = {
      ...exam.structure,
      mock: mock && {
        ...mock,
        scoring: {
          ...mock.scoring,
          finalShares: [
            { citation: { passage: "", sourceId: "notice" }, parts: [OWN_NAME], share: 1 },
          ],
        },
      },
    };

    expect(scoreWrittenParts({ rangeForTask: () => null, structure })).toMatchObject([
      { max: 22, minimum: { unit: "points", value: 8 } },
    ]);
  });

  it("is named for what every day under that paper's name asks", () => {
    const { mock } = SHARED_PAPER.structure;

    const twoDays = mock && {
      ...mock,
      sections: [1, 2].flatMap((day) =>
        mock.sections.map((section) => ({
          ...section,
          day,
          tasks: section.tasks?.map((task) => ({ ...task, description: `Задание дня ${day}` })),
        })),
      ),
    };

    const list = listExamWords({
      ...SHARED_PAPER,
      structure: { ...SHARED_PAPER.structure, mock: twoDays },
    });

    expect(list.find(({ kind }) => kind === "writtenPart")?.asks).toStrictEqual([
      WRITTEN_PASSAGE,
      "Задание дня 1",
      "Задание дня 2",
    ]);
  });

  it("reads by its paper's name until it has one", () => {
    const unnamed = localizeExam(SHARED_PAPER, PAPER_WORDS).structure;

    expect(unnamed.mock?.sections.map(({ name }) => name)).toStrictEqual([
      "Exam Paper",
      "Exam Paper",
    ]);

    expect(unnamed.mock?.sections[1]).not.toHaveProperty("ownName");
  });

  it("takes the name of the subject the exam lists that test as, and that test's points", () => {
    const listed = withWrittenTest(TJPB);
    const text = toWrittenPartText(TJPB);

    expect(listExamWords(listed)).toContainEqual(
      expect.objectContaining({ sameAs: "Prova Discursiva", text }),
    );

    const { structure } = localizeExam(listed, { [text]: "Prova Discursiva" });

    expect(scoreWrittenParts({ rangeForTask: () => null, structure })).toMatchObject([
      { max: 40, name: "Prova Discursiva" },
    ]);
  });

  it("is all an exam owes a learner who reads its documents' language", () => {
    const list = listExamWords(SHARED_PAPER);

    const words = fillOfficialWords({ blueprintLanguage: "ru", language: "ru", list, stored: {} });

    expect(missingExamWords({ list, words }).map(({ text }) => text)).toStrictEqual([WRITTEN_PART]);
  });

  it.each(["Exam paper", "Algebra"])("can't be named %s, which names something else", (name) => {
    expect(
      changedWordingProblems({
        after: { ...PAPER_WORDS, [WRITTEN_PART]: name },
        before: PAPER_WORDS,
        exam: SHARED_PAPER,
        language: "en",
      }),
    ).toHaveLength(1);
  });
});
