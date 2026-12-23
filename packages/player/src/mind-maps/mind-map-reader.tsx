"use client";

import { QuestionBack } from "@zoonk/learn/_components/question-actions";
import { StatusRegion } from "@zoonk/learn/_components/status-region";
import { TaskHeaderTitle } from "@zoonk/learn/_components/task-header";
import { TaskActions } from "@zoonk/learn/_components/task-layout";
import { type SaveMindMap } from "@zoonk/learn/mind-maps/mind-map-actions";
import { type MindMapSave, MindMapSaveButton } from "@zoonk/learn/mind-maps/mind-map-save-button";
import {
  type SavedMapTarget,
  toSavedMapKey,
  useMindMapSaves,
} from "@zoonk/learn/mind-maps/use-mind-map-saves";
import { TaskFrame, TaskMainButton, TaskMainLink } from "@zoonk/learn/shell/task-frame";
import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { useShortcut } from "@zoonk/ui/hooks/use-keyboard";
import { useExtracted } from "next-intl";
import { useRef, useState } from "react";
import { useSwipeNavigation } from "../lesson/use-swipe-navigation";
import { type MindMapDeckSource, useDeckTurns, useKeptPlace } from "./deck-place";
import { type DeckSlide, type LessonMindMap, findLessonMap } from "./mind-map-deck";
import { type MindMapReaderHrefs, MindMapReaderMenu } from "./mind-map-reader-menu";
import {
  ChapterMapSlide,
  type ChapterMapView,
  LessonMapSlide,
  SlideFrame,
} from "./mind-map-slides";
import { type ChapterLessons, type LoadLessonMaps } from "./use-chapter-lessons";

export type MindMapReaderActions = { lessonMaps: LoadLessonMaps; save: SaveMindMap };

/** A lesson slide whose chapter is loading, failed or gone has only its chapter's title to show. */
function getSlideTitle({ lesson, slide }: { lesson: LessonMindMap | null; slide: DeckSlide }) {
  if (slide.kind === "chapter") {
    return slide.title;
  }

  return lesson?.title ?? slide.chapterTitle;
}

function DeckDone({ exit }: { exit: string }) {
  const t = useExtracted();

  return (
    <TaskMainLink href={exit} toApp>
      {t({
        description:
          "[button] Finishes an interaction, dismisses a screen, or returns from a result.",
        message: "Done",
      })}
    </TaskMainLink>
  );
}

function EmptyDeck({ exit }: { exit: string }) {
  const t = useExtracted();

  return (
    <TaskFrame
      exitHref={exit}
      exitToApp
      footer={
        <TaskActions>
          <DeckDone exit={exit} />
        </TaskActions>
      }
      headerTitle={<TaskHeaderTitle title={t("Mind maps")} />}
    >
      <p className="text-muted-foreground text-sm" data-slot="mind-map-reader-empty">
        {t("There are no maps to study here yet.")}
      </p>
    </TaskFrame>
  );
}

function Reader({
  actions,
  deck,
  hrefs,
  lessons: loaded,
  saved,
  slide,
  source,
  start,
}: MindMapReaderProps & { slide: DeckSlide }) {
  const t = useExtracted();
  const body = useRef<HTMLDivElement>(null);
  // Kept from map to map while the learner studies, so one who reads the text keeps reading it.
  const [mapView, setMapView] = useState<ChapterMapView>("map");
  const saves = useMindMapSaves({ save: actions.save });

  const { chapters, index, isFirst, isLast, next, previous, restart, turn } = useDeckTurns({
    deck,
    load: actions.lessonMaps,
    loaded,
    start,
  });

  const shown = deck[index] ?? slide;
  const chapterLessons = shown.kind === "lesson" ? chapters.lessons[shown.chapterId] : undefined;

  const lesson =
    shown.kind === "lesson" && Array.isArray(chapterLessons)
      ? findLessonMap({ lessons: chapterLessons, slide: shown })
      : null;

  const lessonId = shown.kind === "lesson" ? shown.lessonId : null;
  const title = getSlideTitle({ lesson, slide: shown });

  const target: SavedMapTarget | null =
    shown.kind === "chapter"
      ? { kind: "chapter", targetId: shown.chapterId }
      : lesson && { kind: "lesson", targetId: lesson.lessonId };

  const savedKeys = new Set(saved.map((map) => toSavedMapKey(map)));

  const savedState = target && { saved: savedKeys.has(toSavedMapKey(target)), target };

  const save: MindMapSave | null = savedState && {
    onToggle: () => saves.toggle(savedState),
    saved: saves.isSaved(savedState),
  };

  useKeptPlace({ chapterId: shown.chapterId, isLast, lessonId, source });
  useSwipeNavigation({ onBack: previous, onForward: next, ref: body });
  useShortcut("next", () => next() && undefined);
  useShortcut("previous", () => previous() && undefined);
  useShortcut("save", () => (save ? save.onToggle() : false));

  return (
    <TaskFrame
      exitHref={hrefs.exit}
      exitToApp
      fit="always"
      footer={
        <TaskActions data-slot="mind-map-reader-actions">
          <QuestionBack disabled={isFirst} label={t("Previous map")} onClick={previous} />

          {isLast ? (
            <DeckDone exit={hrefs.exit} />
          ) : (
            <TaskMainButton onClick={next}>
              {t({
                description:
                  "[navigation-action] Advance to the next question, screen, map, or suggestion.",
                message: "Next",
              })}
            </TaskMainButton>
          )}
        </TaskActions>
      }
      headerEnd={
        <>
          {save && (
            <MindMapSaveButton
              shortcut
              {...save}
              className="shrink-0"
              labelled={false}
              size="icon-bar"
              variant="ghost"
            />
          )}

          <MindMapReaderMenu
            chapterId={shown.chapterId}
            hrefs={hrefs}
            isFirst={isFirst}
            lessonId={lessonId}
            onRestart={restart}
          />
        </>
      }
      headerTitle={
        <>
          <TaskHeaderTitle title={title} />
          <StatusRegion className="sr-only">{title}</StatusRegion>
        </>
      }
    >
      <div
        className="bar-scroller min-h-0 flex-1 overflow-x-clip overflow-y-auto"
        data-slot="mind-map-reader"
        ref={body}
      >
        <SlideFrame key={`${index}`} turn={turn}>
          {shown.kind === "chapter" && save ? (
            <ChapterMapSlide
              onViewChange={(changed) => {
                setMapView(changed);
                body.current?.scrollTo({ top: 0 });
              }}
              save={save}
              slide={shown}
              view={mapView}
            />
          ) : (
            <LessonMapSlide
              lesson={lesson}
              lessons={chapterLessons}
              onRetry={() => chapters.retry(shown.chapterId)}
            />
          )}
        </SlideFrame>
      </div>
    </TaskFrame>
  );
}

type MindMapReaderProps = {
  actions: MindMapReaderActions;
  /** Frozen when the deck opens: what the server sends later doesn't reorder it under the learner. */
  deck: readonly DeckSlide[];
  hrefs: MindMapReaderHrefs;
  /** The lesson maps the server already read, by chapter: those of the map the deck opens on. */
  lessons: ChapterLessons;
  /** Unlike the deck, follows each copy the server sends, so a newer one corrects an older one's. */
  saved: readonly SavedMapTarget[];
  source: MindMapDeckSource;
  start: number;
};

export function MindMapReader(props: MindMapReaderProps) {
  const { deck, start } = useFirstValue({ deck: props.deck, start: props.start });
  const slide = deck[start] ?? deck[0];

  return slide ? (
    <Reader {...props} deck={deck} slide={slide} start={deck[start] ? start : 0} />
  ) : (
    <EmptyDeck exit={props.hrefs.exit} />
  );
}
