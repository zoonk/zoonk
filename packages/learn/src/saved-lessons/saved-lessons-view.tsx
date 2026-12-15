"use client";

import { type SavedLesson } from "@zoonk/core/saved-lessons/contract";
import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import {
  LIST_ROW_CLASS,
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowLinkWithAction,
  ListRowTitle,
} from "../_components/list-group";
import { PageSection, PageSectionHeader, PageSectionTitle } from "../_components/page";
import { BookmarkHint } from "../saves/bookmark-hint";
import { useKeptRows } from "../saves/use-kept-rows";
import { LessonSaveButton } from "./lesson-save-button";
import { type LessonSaves } from "./use-lesson-saves";

const SHOWN_AT_ONCE = 50;

function SavedLessonRow({
  href,
  lesson,
  saves,
}: {
  href: string;
  lesson: SavedLesson;
  saves: LessonSaves;
}) {
  const state = { saved: true, target: lesson.lessonId };

  return (
    <ListRowLinkWithAction
      action={
        <LessonSaveButton
          edge="end"
          labelled={false}
          onToggle={() => saves.toggle(state)}
          saved={saves.isSaved(state)}
          size="icon-lg"
          title={lesson.title}
          variant="ghost"
        />
      }
      href={href}
      lessonWritten
    >
      <ListRowContent>
        <ListRowTitle>{lesson.title}</ListRowTitle>
        {lesson.chapterTitle && <ListRowDescription>{lesson.chapterTitle}</ListRowDescription>}
      </ListRowContent>
    </ListRowLinkWithAction>
  );
}

/** It can't be saved again, so removing it takes the row away at once. */
function UnavailableLessonRow({ lesson, onRemove }: { lesson: SavedLesson; onRemove: () => void }) {
  const t = useExtracted();

  return (
    <div className={cn(LIST_ROW_CLASS, "items-center")} data-slot="unavailable-lesson-row">
      <ListRowContent>
        <ListRowTitle>{lesson.title}</ListRowTitle>
        {lesson.chapterTitle && <ListRowDescription>{lesson.chapterTitle}</ListRowDescription>}
      </ListRowContent>
      <Button
        aria-label={t({
          description: "What screen readers say for Remove, naming the lesson.",
          message: "Remove {title} from saved lessons",
          values: { title: lesson.title },
        })}
        onClick={onRemove}
        size="sm"
        variant="outline"
      >
        {t({
          description: "[unsave] Remove a mind map or lesson from the learner’s saved items.",
          message: "Remove",
        })}
      </Button>
    </div>
  );
}

function Unavailable({ lessons, saves }: { lessons: readonly SavedLesson[]; saves: LessonSaves }) {
  const t = useExtracted();
  const titleId = useId();

  return (
    <PageSection aria-labelledby={titleId}>
      <PageSectionHeader>
        <PageSectionTitle id={titleId}>{t("No longer available")}</PageSectionTitle>
      </PageSectionHeader>
      <ListGroup as="ul">
        {lessons.map((lesson) => (
          <li key={lesson.lessonId}>
            <UnavailableLessonRow
              lesson={lesson}
              onRemove={() => saves.toggle({ saved: true, target: lesson.lessonId })}
            />
          </li>
        ))}
      </ListGroup>
    </PageSection>
  );
}

/** The one thing to do, over where saving happens, drawn. */
function NothingSaved({ hintTitle }: { hintTitle: string | null }) {
  const t = useExtracted();

  return (
    <div className="flex flex-col gap-8">
      <p className="text-muted-foreground text-sm">
        {t({
          description:
            "On Your lessons' Saved tab while nothing is saved, over a drawing of a lesson's top bar with its bookmark ringed.",
          message: "Tap the bookmark in any lesson.",
        })}
      </p>
      <BookmarkHint kind="lesson" title={hintTitle} />
    </div>
  );
}

/** Newest save first, the lessons that open, then those that can't anymore. */
export function SavedLessonsView({
  hintTitle,
  href,
  lessons,
  saves,
}: {
  /** The lesson the drawing of a lesson's top bar names while nothing is saved. */
  hintTitle: string | null;
  href: (lessonId: string) => string;
  lessons: readonly SavedLesson[];
  saves: LessonSaves;
}) {
  const t = useExtracted();
  const [shown, setShown] = useState(SHOWN_AT_ONCE);

  // A save that can no longer open has no bookmark to tap again, so its Remove takes it away.
  const rows = useKeptRows({
    isKept: (lesson) => lesson.available && saves.isTouched(lesson.lessonId),
    isSaved: (lesson) => saves.isSaved({ saved: true, target: lesson.lessonId }),
    keyOf: (lesson) => lesson.lessonId,
    rows: lessons,
  });

  const open = rows.filter((lesson) => lesson.available);
  const gone = rows.filter((lesson) => !lesson.available);

  if (open.length === 0 && gone.length === 0) {
    return <NothingSaved hintTitle={hintTitle} />;
  }

  return (
    <>
      {open.length > 0 && (
        <ListGroup aria-label={t("Saved lessons")} as="ul">
          {open.slice(0, shown).map((lesson) => (
            <li key={lesson.lessonId}>
              <SavedLessonRow href={href(lesson.lessonId)} lesson={lesson} saves={saves} />
            </li>
          ))}
        </ListGroup>
      )}

      {open.length > shown && (
        <Button
          className="self-start"
          onClick={() => setShown(shown + SHOWN_AT_ONCE)}
          variant="outline"
        >
          {t("Show more")}
        </Button>
      )}

      {gone.length > 0 && <Unavailable lessons={gone} saves={saves} />}
    </>
  );
}
