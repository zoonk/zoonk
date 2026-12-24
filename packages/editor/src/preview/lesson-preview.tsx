import { type LessonPreview as Preview } from "@zoonk/core/brands/courses/lesson-preview";
import { DrawnMath } from "@zoonk/learn/rich-text/drawn-math";
import { wordLessonTutor } from "@zoonk/player/questions/tutor-suggestion-words";
import { type CheckPreviewAnswer, PreviewPlayer } from "./preview-player";

/**
 * A lesson in the player learners get, for someone on the team that writes it: nothing is saved, no
 * model answers and nobody becomes a learner. It fills the screen, so its page draws nothing around it.
 */
export async function LessonPreview({
  check,
  exitHref,
  isHelp,
  isVisitor,
  preview,
}: {
  check: CheckPreviewAnswer;
  /** Where the lesson is edited, which its ✕ and its end go back to. */
  exitHref: string;
  /** Where people learn for work, the helper is a plain button and never the buddy. */
  isHelp?: boolean;
  /** Somebody trying it before an account. */
  isVisitor?: boolean;
  preview: Preview;
}) {
  return (
    <DrawnMath content={preview.lesson}>
      <PreviewPlayer
        check={check}
        exitHref={exitHref}
        isHelp={isHelp}
        isVisitor={isVisitor}
        preview={preview}
        words={await wordLessonTutor(preview.lesson.language)}
      />
    </DrawnMath>
  );
}
