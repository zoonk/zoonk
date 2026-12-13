import { type LibraryLessonDetail } from "@/data/lessons/get-library-lesson";
import { getAdminTimeZone } from "@/lib/admin-time-zone";
import { formatDateTime } from "@/lib/format";
import {
  MAX_LESSON_DRAFTS,
  parseHeldBackDrafts,
} from "@zoonk/core/library/generation/held-back-drafts";
import { ALPHABET_IDENTITY_PREFIX } from "@zoonk/core/library/language/alphabet/alphabet-identity";
import { RedraftLessonDialog } from "./redraft-lesson-dialog";

type Lesson = LibraryLessonDetail["lesson"];

export async function LessonHeldBack({ lesson }: { lesson: Lesson }) {
  const timeZone = await getAdminTimeZone();
  const drafts = parseHeldBackDrafts(lesson.heldBackDrafts);

  if (drafts.length === 0 && !lesson.setAsideAt) {
    return "—";
  }

  const status = [
    drafts.length > 0 ? `${drafts.length} of ${MAX_LESSON_DRAFTS} drafts` : null,
    lesson.setAsideAt ? `Set aside ${formatDateTime(lesson.setAsideAt, { timeZone })}` : null,
  ];

  return (
    <div className="flex flex-col gap-2">
      <span>{status.filter(Boolean).join(" · ")}</span>

      {lesson.setAsideAt &&
      !lesson.owner &&
      !lesson.identityKey.startsWith(ALPHABET_IDENTITY_PREFIX) ? (
        <RedraftLessonDialog lessonId={lesson.id} title={lesson.title} />
      ) : null}

      <ol className="flex flex-col gap-2">
        {drafts.map((draft) => (
          <li className="flex flex-col gap-0.5" key={draft.runId + draft.heldBackAt}>
            <span className="text-muted-foreground text-xs">
              {draft.model} · {formatDateTime(draft.heldBackAt, { timeZone })}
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
