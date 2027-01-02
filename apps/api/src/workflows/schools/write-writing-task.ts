import {
  type TaskFinding,
  type WritingTask,
  type WritingTaskInput,
  finishTask,
} from "@zoonk/core/library/official-units/writing-task";
import { askModel } from "../_shared/ask-model";
import { type KeepAnswer } from "./keep-answer";
import {
  checkTaskStep,
  readTaskAsStudentStep,
  readTaskAsTeacherStep,
  swapTaskWordsStep,
  writeTaskStep,
} from "./steps/writing-task-steps";
import { writeUntilSound } from "./write-until-sound";

const stopsTask = ({ stops }: TaskFinding) => stops;

/** Something for a class to write, read by a teacher and a student like the class is. */
export async function writeWritingTask(
  input: WritingTaskInput,
  { canWait, keep }: { canWait: boolean; keep: KeepAnswer },
): Promise<WritingTask> {
  const { draft, fixes, reading } = await writeUntilSound({
    judge: async ({ draft: judged, earlier, round }) => {
      const read = { draft: judged, input };

      const found = await Promise.all([
        keep(`task-teacher:${round}`, (at) => readTaskAsTeacherStep({ ...read, earlier }, at)),
        checkTaskStep(read),
        earlier ? [] : keep("task-student", (at) => readTaskAsStudentStep(read, at)),
      ]);

      const findings: TaskFinding[] = found.flat();
      return { findings, swapped: await swapTaskWordsStep({ ...read, findings }) };
    },
    rewrite: ({ draft: previous, findings, round }) =>
      keep(`task:${round}`, (at) =>
        askModel({
          ask: (turn) => writeTaskStep({ findings, input, previous }, { at, turn }),
          canWait,
        }),
      ),
    stops: stopsTask,
    writeFirst: () =>
      keep("task:0", (at) =>
        askModel({ ask: (turn) => writeTaskStep({ input }, { at, turn }), canWait }),
      ),
  });

  return finishTask({ draft, findings: reading.findings, fixes, input });
}
