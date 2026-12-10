import "server-only";
import {
  type LanguageLessonParams,
  type PublishedLanguageLesson,
  formatLanguageLessonInputs,
  getSystemPrompt,
  runLanguageLessonTask,
  tipSchema,
} from "./language-lesson";
import tipPrompt from "./language-lesson-tip.prompt.md";

export type LanguageLessonTipParams = LanguageLessonParams & {
  lesson: PublishedLanguageLesson & { practice: { template: string; answer: string }[] };
};

/**
 * A published lesson's tip, written again as steps from the paragraph it has, by the lesson's own
 * writer and rules.
 */
export async function generateLanguageLessonTip(params: LanguageLessonTipParams) {
  const userPrompt = `${formatLanguageLessonInputs(params)}
LESSON:
${JSON.stringify(params.lesson, null, 1)}
`;

  return runLanguageLessonTask({
    instructions: getSystemPrompt({ ...params, addendum: tipPrompt }),
    output: tipSchema,
    params,
    task: "language-lesson-tip",
    userPrompt,
  });
}
