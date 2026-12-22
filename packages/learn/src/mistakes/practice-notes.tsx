import { useExtracted } from "next-intl";
import { LessonSummaryIdeas } from "../_components/lesson-summary-ideas";
import { DrillAnswerNotes, hasDrillAnswerNotes } from "./drill/drill-answer-notes";
import { type Drill, isIdeaFirst } from "./drill/drill-types";
import { type MistakePracticeFeedback } from "./mistake-practice-state";
import { RuleContrast } from "./rule-contrast";
import { type useMistakePractice } from "./use-mistake-practice";

type Graded = Extract<
  ReturnType<typeof useMistakePractice>["state"]["phase"],
  { kind: "feedback" }
>;

function hasNotebookNote({ feedback }: Graded): boolean {
  return feedback.fixedMistakeIds.length > 1 || feedback.requiresLaterDay;
}

/** What the mark can't say: how many entries one answer fixed, or why a right answer fixed none yet. */
function NotebookNote({ feedback }: { feedback: NonNullable<MistakePracticeFeedback> }) {
  const t = useExtracted();
  const count = feedback.fixedMistakeIds.length;

  if (count > 1) {
    return (
      <p className="text-muted-foreground text-sm">
        {t("{count, plural, one {# mistake fixed} other {# mistakes fixed}}", { count })}
      </p>
    );
  }

  if (feedback.requiresLaterDay) {
    return (
      <p className="text-muted-foreground text-sm">
        {t({
          description:
            "After a right answer to a question the learner missed earlier the same day. A mistake is fixed only by a right answer on a later day.",
          message: "This question comes back another day to make sure.",
        })}
      </p>
    );
  }

  return null;
}

/** What the notebook adds to Explain; null when it has nothing, so Explain isn't offered for it. */
export function getNotes({ drill, graded }: { drill: Drill; graded: Graded }): React.ReactNode {
  const answer = { drill, notSure: "dontKnow" in graded.answer, trap: graded.feedback.trap };

  const lesson = isIdeaFirst(drill) ? drill.lesson : null;

  if (!lesson && !hasDrillAnswerNotes(answer) && !hasNotebookNote(graded)) {
    return null;
  }

  return (
    <>
      <DrillAnswerNotes {...answer} />
      <NotebookNote feedback={graded.feedback} />
      {lesson && (
        <section>
          <h3 className="text-sm font-medium">{lesson.title}</h3>
          {lesson.rule ? (
            <div className="flex flex-col gap-3 pt-2">
              <p className="leading-relaxed">{lesson.ideas.join(" ")}</p>
              <RuleContrast contrast={lesson.rule.contrast} />
            </div>
          ) : (
            <LessonSummaryIdeas ideas={lesson.ideas} />
          )}
        </section>
      )}
    </>
  );
}
