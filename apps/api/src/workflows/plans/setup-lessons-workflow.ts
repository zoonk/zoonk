import {
  SETUP_LESSONS_READY_STEP,
  type SetupLessonStepName,
} from "@zoonk/core/library/generation/generation-steps";
import { writeSetupLesson } from "@zoonk/core/library/tools/find-or-create-setup-lesson";
import { type SetupLessonWriting } from "@zoonk/core/library/tools/setup-lesson-contract";
import { type QuestionWritingResult, runQuestionWriting } from "../goals/question-writing-run";

async function writeSetupLessonStep(input: {
  tool: SetupLessonWriting["tools"][number];
  writing: SetupLessonWriting;
}): Promise<void> {
  "use step";

  await writeSetupLesson(input);
}

export async function setupLessonsWorkflow(
  writing: SetupLessonWriting,
): Promise<QuestionWritingResult> {
  "use workflow";

  return runQuestionWriting<SetupLessonStepName>({
    steps: { ready: SETUP_LESSONS_READY_STEP, write: "writeSetupLessons" },
    write: async () => {
      await Promise.all(writing.tools.map((tool) => writeSetupLessonStep({ tool, writing })));
      return "written";
    },
  });
}
