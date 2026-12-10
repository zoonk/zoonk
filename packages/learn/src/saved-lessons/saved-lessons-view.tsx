"use client";

import { type SavedLesson } from "@zoonk/core/saved-lessons/contract";
import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { EllipsisIcon, XIcon } from "lucide-react";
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
import { SavedBookmarkIcon } from "../saves/save-button";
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

/** A lesson's top bar, drawn small with its bookmark ringed, shows where saving happens. */
function BookmarkHint({ title }: { title: string | null }) {
  return (
    <div
      aria-hidden="true"
      className="border-border flex w-full max-w-md flex-col overflow-hidden rounded-2xl border"
      data-slot="bookmark-hint"
    >
      <div className="flex h-14 items-center gap-3 border-b px-4">
        <XIcon className="text-muted-foreground size-5 shrink-0" />
        <span className="min-w-0 flex-1 truncate text-center text-sm font-medium">{title}</span>
        <span className="bg-energy/15 ring-energy/40 flex size-9 shrink-0 items-center justify-center rounded-full ring-2">
          <SavedBookmarkIcon className="text-energy size-4.5" saved={false} />
        </span>
        <EllipsisIcon className="text-muted-foreground size-5 shrink-0" />
      </div>
      <div className="flex flex-col gap-3 px-5 py-5">
        <span className="bg-surface-3 h-2 w-2/3 rounded-full" />
        <span className="bg-surface-3 h-2 w-11/12 rounded-full" />
        <span className="bg-surface-3 h-2 w-4/5 rounded-full" />
        <span className="bg-surface-3 h-2 w-1/2 rounded-full" />
      </div>
    </div>
  );
}

/** Where saving happens, drawn, over the one thing to do. */
function NothingSaved({ hintTitle }: { hintTitle: string | null }) {
  const t = useExtracted();

  return (
    <div className="flex flex-col gap-4">
      <BookmarkHint title={hintTitle} />
      <p className="text-muted-foreground text-sm">
        {t({
          description:
            "On Your lessons' Saved tab while nothing is saved, under a drawing of a lesson's top bar with its bookmark ringed.",
          message: "Tap the bookmark in any lesson.",
        })}
      </p>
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
