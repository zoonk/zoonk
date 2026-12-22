import { AnswerOption, AnswerOptionGroup } from "@zoonk/learn/_components/answer-option";
import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { useSpokenText } from "@zoonk/learn/rich-text/use-spoken-text";
import { FIRST_ANSWER_PARAM } from "@zoonk/learner-web/lib/lessons/lesson-origin";
import { shortcutKeys } from "@zoonk/ui/lib/shortcuts";
import { FirstAnswerForm } from "./first-answer-form";

export function FirstScreenChoices({
  action,
  lessonId,
  options,
  origin,
  question,
}: {
  action: string;
  lessonId: string;
  origin: string;
  options: { id: string; text: string }[];
  question: string;
}) {
  const spoken = useSpokenText();

  return (
    <FirstAnswerForm
      action={action}
      count={options.length}
      label={spoken.blocks(question)}
      lessonId={lessonId}
      origin={origin}
    >
      <AnswerOptionGroup role="group">
        {options.map((option, index) => (
          <AnswerOption
            aria-keyshortcuts={shortcutKeys("pick", index)}
            key={option.id}
            marker={index + 1}
            name={FIRST_ANSWER_PARAM}
            picked={false}
            type="submit"
            value={option.id}
          >
            <LessonRichText text={option.text} />
          </AnswerOption>
        ))}
      </AnswerOptionGroup>
    </FirstAnswerForm>
  );
}
