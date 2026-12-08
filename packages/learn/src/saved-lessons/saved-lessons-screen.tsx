"use client";

import { type SavedLesson } from "@zoonk/core/saved-lessons/contract";
import { Button } from "@zoonk/ui/components/button";
import { DetailHero, DetailHeroText, DetailTitle } from "@zoonk/ui/components/detail";
import { cn } from "@zoonk/ui/lib/utils";
import { EllipsisIcon, HistoryIcon, XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { DetailContent, DetailLayout } from "../_components/detail-page";
import {
  LIST_ROW_CLASS,
  ListGroup,
  ListRowBody,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLeading,
  ListRowLink,
  ListRowLinkWithAction,
  ListRowTitle,
  ListRowTrailing,
} from "../_components/list-group";
import {
  PageSection,
  PageSectionHeader,
  PageSectionTitle,
  PageSubtitle,
} from "../_components/page";
import { SavedBookmarkIcon } from "../saves/save-button";
import { useKeptRows } from "../saves/use-kept-rows";
import { LearnPageBar } from "../shell/learn-bar";
import { LessonSaveButton } from "./lesson-save-button";
import { type LessonSaves, type SaveLesson, useLessonSaves } from "./use-lesson-saves";

export type { SaveLesson } from "./use-lesson-saves";

export type SavedLessonsHrefs = {
  back: string;
  completed: string;
  lesson: (lessonId: string) => string;
};

/** The learner's finished lessons, where there's something to save: how many, and the latest's title. */
export type SavedLessonsCompleted = { count: number; latestTitle: string | null };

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

function NothingSaved({
  completed,
  completedHref,
}: {
  completed: SavedLessonsCompleted;
  completedHref: string;
}) {
  const t = useExtracted();

  return (
    <div className="flex flex-col gap-8">
      <BookmarkHint title={completed.latestTitle} />

      {completed.count > 0 && (
        <ListGroup>
          <ListRowLink href={completedHref}>
            <ListRowLeading>
              <ListRowIcon>
                <HistoryIcon />
              </ListRowIcon>
            </ListRowLeading>
            <ListRowBody>
              <ListRowContent>
                <ListRowTitle>{t("Completed lessons")}</ListRowTitle>
              </ListRowContent>
              <ListRowTrailing>
                <span className="tabular-nums">{completed.count}</span>
              </ListRowTrailing>
            </ListRowBody>
          </ListRowLink>
        </ListGroup>
      )}
    </div>
  );
}

export function SavedLessonsScreen({
  completed,
  hrefs,
  lessons,
  save,
}: {
  completed: SavedLessonsCompleted;
  hrefs: SavedLessonsHrefs;
  /** Newest save first. */
  lessons: readonly SavedLesson[];
  save: SaveLesson;
}) {
  const t = useExtracted();
  const saves = useLessonSaves(save);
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
  const empty = open.length === 0 && gone.length === 0;

  return (
    <DetailLayout
      bar={
        <LearnPageBar
          back={{ href: hrefs.back }}
          listed="learner"
          root
          title={t("Saved lessons")}
        />
      }
      data-slot="saved-lessons"
      measure="list"
    >
      <DetailHero>
        <DetailHeroText>
          <DetailTitle>{t("Saved lessons")}</DetailTitle>
          {empty && (
            <PageSubtitle>
              {t({
                description:
                  "Under Saved lessons while nothing is saved, over a drawing of a lesson's top bar with its bookmark ringed.",
                message: "Tap the bookmark in any lesson.",
              })}
            </PageSubtitle>
          )}
        </DetailHeroText>
      </DetailHero>

      <DetailContent>
        {empty && <NothingSaved completed={completed} completedHref={hrefs.completed} />}

        {open.length > 0 && (
          <ListGroup aria-label={t("Saved lessons")} as="ul">
            {open.slice(0, shown).map((lesson) => (
              <li key={lesson.lessonId}>
                <SavedLessonRow
                  href={hrefs.lesson(lesson.lessonId)}
                  lesson={lesson}
                  saves={saves}
                />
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
      </DetailContent>
    </DetailLayout>
  );
}
