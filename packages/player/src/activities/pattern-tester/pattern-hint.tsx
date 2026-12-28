import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { ActivityHintRow } from "../_components/activity-hint";

type Hint = { hint: string; mistake: string };

export function PatternHint({ hint, literalNumbers }: { hint: Hint; literalNumbers: boolean }) {
  return (
    <li>
      <ActivityHintRow>
        <span className="font-semibold after:content-[':_']">
          <LessonRichText literalNumbers={literalNumbers} text={hint.mistake} />
        </span>
        <LessonRichText literalNumbers={literalNumbers} text={hint.hint} />
      </ActivityHintRow>
    </li>
  );
}
