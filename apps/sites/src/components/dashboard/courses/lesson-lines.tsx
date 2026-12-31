"use client";

import {
  type BrandCourseDetail,
  type OutlineChapter,
  type OutlineLesson,
} from "@zoonk/core/brands/courses/get-brand-course";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowLinkWithAction,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { cn } from "@zoonk/ui/lib/utils";
import { ImagePlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { LessonVisits, OpenedCount } from "../lessons/lesson-row";
import { putLesson, stepLesson } from "./course-outline";
import { toLessonHref } from "./lesson-href";
import { LessonItems } from "./lesson-items";
import { LessonMark } from "./lesson-mark";
import { type CourseEdits } from "./use-course-edits";
import { useLessonNote } from "./use-lesson-note";
import { WaitingDot } from "./waiting-dot";

function Shots({ count }: { count: number }) {
  const t = useExtracted();

  return (
    <span className="text-muted-foreground flex shrink-0 items-center gap-1 self-center rounded-sm border border-dashed px-1.5 py-0.5 font-mono text-xs tabular-nums">
      <ImagePlusIcon aria-hidden="true" className="size-3.5" />
      <span aria-hidden="true">{count}</span>
      <span className="sr-only">
        {t({
          description:
            "Read by screen readers beside a lesson that waits for pictures only its company can take.",
          message: "{count, plural, one {# picture to add} other {# pictures to add}}",
          values: { count },
        })}
      </span>
    </span>
  );
}

function LessonWords({
  lesson,
  showsCounts,
  showsMark,
}: {
  lesson: OutlineLesson;
  showsCounts: boolean;
  showsMark: boolean;
}) {
  const t = useExtracted();
  const { counts, hasWaiting, isNamed, state, title } = lesson;
  const note = useLessonNote()(state);
  const isCounted = showsCounts && counts !== null && counts.opened > 0;

  return (
    <>
      {showsMark && (
        <ListRowLeading>
          <LessonMark state={state} />
        </ListRowLeading>
      )}
      <ListRowContent className={cn(isCounted && "gap-2")}>
        <span className="flex items-start justify-between gap-3">
          <ListRowTitle className={cn(!isNamed && "text-muted-foreground")}>
            {title}
            {hasWaiting && <WaitingDot />}
          </ListRowTitle>
          {(state.isEdited || isCounted) && (
            <span className="text-muted-foreground flex h-lh shrink-0 items-center font-mono text-xs tabular-nums">
              {state.isEdited
                ? t({
                    description: "Beside a lesson with changes that aren't live.",
                    message: "Changed",
                  })
                : isCounted && <OpenedCount counts={counts} />}
            </span>
          )}
        </span>
        {note && <ListRowDescription>{note}</ListRowDescription>}
        {isCounted && <LessonVisits counts={counts} />}
      </ListRowContent>
      {state.shots > 0 && <Shots count={state.shots} />}
    </>
  );
}

type LessonsProps = {
  canEdit: boolean;
  chapter: OutlineChapter;
  course: BrandCourseDetail;
  edits: CourseEdits;
  /** Starts one a translation has nowhere yet. */
  onMissing: (lesson: OutlineLesson) => void;
  onRename: (id: string) => void;
};

/** A chapter's lessons, each with how far it is, until all of the course is there. */
export function LessonLines({
  canEdit,
  chapter,
  course,
  edits,
  onMissing,
  onRename,
}: LessonsProps) {
  const t = useExtracted();
  const { chapters, id: courseId, onPage, teamOnly } = course;
  const { arrange, removeLesson } = edits;
  const follows = onPage?.isTranslation ?? false;

  // A course being made shows how far each lesson is, and one on the page what people do with it.
  const isMade = teamOnly || onPage?.isLive === true;

  const showsMark =
    !isMade || chapters.some(({ lessons }) => lessons.some(({ state }) => state.status !== "live"));

  const others = chapters.filter(({ id }) => id !== chapter.id);
  const isLastOfTeam = teamOnly && chapter.lessons.length === 1;

  function toMove(id: string, by: -1 | 1) {
    const next = stepLesson(chapters, id, by);
    // A team's chapter never waits empty.
    const isEmptied = isLastOfTeam && next !== null;
    return next && !isEmptied ? () => arrange(next) : undefined;
  }

  return (
    <ListGroup>
      {chapter.lessons.map((lesson) => {
        const { id, isElsewhere, isNamed, state, title } = lesson;
        const words = <LessonWords lesson={lesson} showsCounts={isMade} showsMark={showsMark} />;

        return isNamed ? (
          <ListRowLinkWithAction
            action={
              canEdit &&
              !follows && (
                <LessonItems
                  isElsewhere={isElsewhere}
                  label={t("Change “{title}”", { title })}
                  moves={{ onDown: toMove(id, 1), onUp: toMove(id, -1) }}
                  onMoveTo={(chapterId) =>
                    arrange(
                      putLesson(chapters, {
                        chapterId,
                        id,
                        place: chapters.find((row) => row.id === chapterId)?.lessons.length ?? 0,
                      }),
                    )
                  }
                  onRemove={() => removeLesson({ chapterId: chapter.id, id })}
                  onRename={state.savedAt ? undefined : () => onRename(id)}
                  others={isLastOfTeam ? [] : others}
                />
              )
            }
            href={toLessonHref({ courseId, id, teamOnly })}
            key={id}
          >
            {words}
          </ListRowLinkWithAction>
        ) : (
          <ListRowButton disabled={!canEdit} key={id} onClick={() => onMissing(lesson)}>
            {words}
          </ListRowButton>
        );
      })}
    </ListGroup>
  );
}
