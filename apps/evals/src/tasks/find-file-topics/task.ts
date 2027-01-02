import { createFixedScore } from "@/lib/score";
import { type Task, type TaskScorer } from "@/lib/types";
import { isQuoted } from "@zoonk/ai/tasks/schools/file-topic-checks";
import {
  type FileTopics,
  type FindFileTopicsParams,
  findFileTopics,
} from "@zoonk/ai/tasks/schools/find-file-topics";
import { type FileTopicsExpected, TEST_CASES } from "./test-cases";

const RIGHT = 10;
/** The teacher adds a code that's missing. One that's wrong says a class was taught what it wasn't. */
const MISSED = 6;
const WRONG = 1;

const score: TaskScorer<FileTopicsExpected> = ({ output, testCase }) => {
  const { topics } = JSON.parse(output) as FileTopics;
  const { file } = testCase.userInput as FindFileTopicsParams;

  const {
    absent = [],
    items,
    onlyHere: [leastOwn, mostOwn] = [0, 0],
    topics: [least, most],
  } = testCase.expected ?? { items: [], topics: [0, 0] };

  const said = topics.flatMap(({ item }) => item ?? []);

  const words = JSON.stringify(
    topics.map(({ canDo, name, title }) => [title, name, canDo]),
  ).toLowerCase();

  const own = topics.filter(({ onlyHere }) => onlyHere && isQuoted({ file, quote: onlyHere }));
  const missing = items.filter((item) => !said.includes(item));

  const wrong = [
    ...absent.filter((word) => words.includes(word)).map((word) => `A topic says "${word}".`),
    ...said.filter((item) => !items.includes(item)).map((item) => `Item ${item} isn't in it.`),
    ...topics
      .filter(({ quote }) => !isQuoted({ file, quote }))
      .map(({ title }) => `"${title}" quotes words the file doesn't have.`),
    ...(own.length < leastOwn || own.length > mostOwn
      ? [`It says ${own.length} topics are only in this file.`]
      : []),
    ...(topics.length < least || topics.length > most ? [`It found ${topics.length} topics.`] : []),
  ];

  const right = missing.length > 0 ? MISSED : RIGHT;

  return createFixedScore({
    conclusion:
      [...wrong, ...missing.map((item) => `Item ${item} was missed.`)].join(" ") ||
      "Every topic is in the file.",
    score: wrong.length > 0 ? WRONG : right,
  });
};

export const findFileTopicsTask: Task<FindFileTopicsParams, FileTopics, FileTopicsExpected> = {
  description: "Say what a teacher's own file can teach, and which official items it answers",
  generate: findFileTopics,
  id: "find-file-topics",
  name: "Find file topics",
  priorities: {
    distribution: "private",
    first: "quality",
    reads: "The teacher who brought the file, who picks which become lessons",
    reason:
      "A wrong code says a class was taught what it wasn't, and an invented topic wastes a lesson",
    waits: "The teacher, with the file just chosen",
  },
  score,
  testCases: TEST_CASES,
};
