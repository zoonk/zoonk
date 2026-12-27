import { QuestionTitle } from "@zoonk/learn/_components/question-title";
import { LessonContext } from "../_components/lesson-step-text";

/** One quiet line for what's new, over what to do, which is enough by itself. */
export function DrawnTask({ ask, id, text }: { ask: string; id: string; text?: string }) {
  return (
    <div className="flex flex-col gap-2 [@media(height<41rem)]:gap-1" id={id}>
      <LessonContext>{text}</LessonContext>
      <QuestionTitle text={ask} />
    </div>
  );
}
