import { type ToolLesson } from "@zoonk/ai/tasks/tool-lesson/tool-lesson-schema";

const QUOTED_LINE = /^>\s?(?<words>.*)$/gmu;
const HAS_MARKS = /^[“"«„‘'「『]/u;

/** No screen draws a quote's own line, so somebody's words come between quotation marks. */
function withQuotationMarks(text: string): string {
  return text.replaceAll(QUOTED_LINE, (_line, words: string) => {
    const said = words.trim();
    return said === "" || HAS_MARKS.test(said) ? said : `“${said}”`;
  });
}

function tidy<TScreen extends { text: string }>(screen: TScreen): TScreen {
  return { ...screen, text: withQuotationMarks(screen.text) };
}

/** What code repairs by itself in a lesson's words, before anything checks them. */
export function tidyLesson(lesson: ToolLesson): ToolLesson {
  return {
    ...lesson,
    cases: lesson.cases.map((one) => tidy(one)),
    first: lesson.first.map((one) => tidy(one)),
    ...(lesson.question && { question: tidy(lesson.question) }),
    ...(lesson.questions && { questions: lesson.questions.map((one) => tidy(one)) }),
    tries: lesson.tries.map((one) => tidy(one)),
    ...(lesson.written && { written: lesson.written.map((one) => tidy(one)) }),
  };
}
