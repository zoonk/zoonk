import { type LibraryLessonDetail } from "@/data/lessons/get-library-lesson";
import { formatDateTime } from "@/lib/format";
import {
  MAX_LESSON_DRAFTS,
  parseHeldBackDrafts,
} from "@zoonk/core/library/generation/held-back-drafts";
import { RedraftLessonDialog } from "./redraft-lesson-dialog";

type Lesson = LibraryLessonDetail["lesson"];

export function LessonHeldBack({ lesson }: { lesson: Lesson }) {
  const drafts = parseHeldBackDrafts(lesson.heldBackDrafts);

  if (drafts.length === 0) {
    return "—";
  }

  return (
    <div className="flex flex-col gap-2">
      <span>
        {drafts.length} of {MAX_LESSON_DRAFTS} drafts
        {lesson.setAsideAt ? ` · set aside ${formatDateTime(lesson.setAsideAt)}` : ""}
      </span>

      {lesson.setAsideAt && !lesson.owner ? (
        <RedraftLessonDialog lessonId={lesson.id} title={lesson.title} />
      ) : null}

      <ol className="flex flex-col gap-2">
        {drafts.map((draft) => (
          <li className="flex flex-col gap-0.5" key={draft.runId + draft.heldBackAt}>
            <span className="text-muted-foreground text-xs">
              {draft.model} · {formatDateTime(draft.heldBackAt)}
            </span>

            {draft.problems.map((problem) => (
              <span className="max-w-md text-xs" key={`${problem.screen}:${problem.problem}`}>
                {problem.screen === null ? "Whole lesson" : `Screen ${problem.screen + 1}`}:{" "}
                {problem.problem}
              </span>
            ))}
          </li>
        ))}
      </ol>
    </div>
  );
}
