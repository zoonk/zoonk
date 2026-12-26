import { type Task, type TaskCodeChecks } from "@/lib/types";
import {
  type WriteWritingTaskParams,
  writeWritingTask,
} from "@zoonk/ai/tasks/schools/write-writing-task";
import { findWritingTaskProblems } from "@zoonk/ai/tasks/schools/writing-task-checks";
import { type WrittenTask } from "@zoonk/ai/tasks/schools/writing-task-schema";
import { FITS_STUDENTS_CRITERION } from "../_fixtures/school-criteria";
import { TEST_CASES, type WritingTaskExpected } from "./test-cases";

const checkTask: TaskCodeChecks<WritingTaskExpected> = ({ output, testCase }) => {
  const task = JSON.parse(output) as WrittenTask;
  const { shelf, stage } = testCase.userInput as WriteWritingTaskParams;
  const problems = findWritingTaskProblems({ shelfSize: shelf.length, stage, task });
  const { kinds = [] } = testCase.expected ?? {};

  const checks = [
    { passed: problems.length === 0, problem: problems.map(({ problem }) => problem).join(" ") },
    { passed: kinds.includes(task.kind), problem: `Calls it "${task.kind}"` },
  ];

  const failed = checks.filter(({ passed }) => !passed);

  return {
    judgedOutput: output,
    passed: checks.length - failed.length,
    problems: failed.map(({ problem }) => problem),
    total: checks.length,
  };
};

export const writeWritingTaskTask: Task<WriteWritingTaskParams, WrittenTask, WritingTaskExpected> =
  {
    codeChecks: checkTask,
    criteria: [
      {
        expectations:
          "Write the first lines yourself, as a student with nothing special to say. Notice a request you'd have to read twice, a reader nobody believes in, a topic that leaves somebody out, and a text to read first that gives nothing to use or does the work.",
        id: "everyoneCanWrite",
        label: "Every student has something to write",
      },
      {
        expectations:
          "Could a student do everything the request says and skip what the official item asks? Notice an item that's one piece of a text and isn't named.",
        id: "asksItem",
        label: "Asks for what the item asks",
      },
      FITS_STUDENTS_CRITERION,
    ],
    description:
      "Write what a teacher gives a class to write for one official item, with a text or two to read first",
    generate: writeWritingTask,
    id: "write-writing-task",
    name: "Write something to write",
    priorities: {
      distribution: "shared",
      first: "quality",
      reads: "A teacher before giving it, then every student who writes",
      reason: "Every school that teaches the item gives this one",
      waits: "Nobody: it's written ahead with the class",
    },
    testCases: TEST_CASES,
  };
