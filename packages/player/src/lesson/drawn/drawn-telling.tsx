import { type StepMarks } from "@zoonk/core/library/marks/step-marks-contract";
import { QuestionPages } from "@zoonk/learn/_components/question-pages";
import { LESSON_BODY_CLASS } from "@zoonk/learn/rich-text/rich-text-blocks";
import { cn } from "@zoonk/ui/lib/utils";
import { PlayerReadScene } from "../../components/player-read-scene";
import { LessonStepHeading, useTermHighlighter } from "../_components/lesson-step-text";
import { MarkedText } from "../_components/marked-text";

/** A screen to read: the drawing over its words, or its rows under them (`drawnUnder`). */
export function DrawnTelling({
  children,
  drawnUnder = false,
  labelId,
  marks,
  text,
  title,
}: {
  children: React.ReactNode;
  drawnUnder?: boolean;
  labelId: string;
  marks: StepMarks | null;
  text: string;
  title?: string;
}) {
  const highlighter = useTermHighlighter();

  return (
    <PlayerReadScene className="gap-5 sm:gap-6 [@media(height<41rem)]:gap-3.5">
      <QuestionPages
        fillsPage={!drawnUnder}
        support={
          <div className="flow-root w-full" data-slot="lesson-text" id={labelId}>
            {title && <LessonStepHeading>{title}</LessonStepHeading>}
            <MarkedText className={cn(LESSON_BODY_CLASS, highlighter)} marks={marks} text={text} />
          </div>
        }
      >
        <div className={cn("w-full", !drawnUnder && "order-first")}>{children}</div>
      </QuestionPages>
    </PlayerReadScene>
  );
}
