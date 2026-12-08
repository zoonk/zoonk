import { describe, expect, it } from "vitest";
import { type ExamStructure } from "./blueprint-contract";
import { localizeExam } from "./words/exam-words";
import { listWrittenTasks, preserveWrittenTaskKeys } from "./written-tasks";

const citation = { passage: "", sourceId: "notice" };

const EDITION = {
  check: null,
  citations: [],
  dates: [],
  noticeUrl: null,
  questionCount: null,
  sourceHash: null,
  timeZone: null,
  year: 2027,
};

const UNLISTED: ExamStructure = {
  formats: [],
  mock: {
    adaptive: false,
    citations: [],
    order: null,
    scoring: { description: "", method: "raw" },
    sections: [{ day: null, kind: "written", minutes: 90, name: "Redação", questions: 1 }],
    timeLimitMinutes: 90,
    totalQuestions: 1,
  },
  rules: [],
  subjects: [],
};

const ESSAY_FORMAT: ExamStructure = {
  formats: [
    { citation, description: "Texto dissertativo-argumentativo", kind: "essay", options: null },
  ],
  mock: null,
  rules: [],
  subjects: [],
};

const WORDS = {
  Redação: "Essay",
  "Texto dissertativo-argumentativo": "Argumentative essay",
  Vestibular: "Vestibular",
};

function keysIn(structure: ExamStructure) {
  return listWrittenTasks({ structure }).map(({ key }) => key);
}

function readInEnglish(structure: ExamStructure) {
  const exam = { edition: EDITION, name: "Vestibular", role: null, structure, topicFrequency: [] };
  return localizeExam({ ...exam, structure: preserveWrittenTaskKeys(structure) }, WORDS).structure;
}

describe(preserveWrittenTaskKeys, () => {
  it.each([
    ["a written section that lists no tasks", UNLISTED],
    ["an essay format with no written section", ESSAY_FORMAT],
  ])("keeps the key %s's official words give once it's read in another language", (_, official) => {
    const read = readInEnglish(official);

    expect(
      listWrittenTasks({ structure: read }).map(({ description }) => description),
    ).not.toStrictEqual(
      listWrittenTasks({ structure: official }).map(({ description }) => description),
    );

    expect(keysIn(read)).toStrictEqual(keysIn(official));
  });
});
