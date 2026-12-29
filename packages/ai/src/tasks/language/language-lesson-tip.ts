import "server-only";
import { completeTip } from "./complete-language-lesson";
import {
  type LanguageLessonParams,
  type PublishedLanguageLesson,
  formatLanguageLessonInputs,
  getSystemPrompt,
  runLanguageLessonTask,
} from "./language-lesson";
import {
  type LanguageLessonTip,
  buildTipOnlySchema,
  readLessonShape,
} from "./language-lesson-schema";
import tipPrompt from "./language-lesson-tip.prompt.md";

export type LanguageLessonTipParams = LanguageLessonParams & {
  lesson: PublishedLanguageLesson & { practice: { template: string; answer: string }[] };
};

export async function generateLanguageLessonTip(params: LanguageLessonTipParams) {
  const userPrompt = `${formatLanguageLessonInputs(params)}
LESSON:
${JSON.stringify(params.lesson, null, 1)}
`;

  return runLanguageLessonTask({
    complete: ({ tip }): LanguageLessonTip => ({ tip: completeTip(tip) }),
    instructions: getSystemPrompt({ ...params, addendum: tipPrompt }),
    output: buildTipOnlySchema(readLessonShape(params)),
    params,
    task: "language-lesson-tip",
    userPrompt,
  });
}
