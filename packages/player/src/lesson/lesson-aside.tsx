"use client";

import {
  ListGroup,
  ListRow,
  ListRowBody,
  ListRowButton,
  ListRowContent,
  ListRowLeading,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { TaskAside, TaskAsideContent } from "@zoonk/learn/_components/task-layout";
import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon, CircleHelpIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { TutorConversationLink, TutorDock } from "../questions/tutor-dock";
import { LessonMap } from "./_components/lesson-map";
import { type OutlineRow, getLessonOutline, getScreenRows } from "./_utils/lesson-aside";
import { isLanguageStep, isReadStep } from "./_utils/lesson-steps";
import { useLessonPlayer, useLessonPlayerConfig } from "./lesson-player-context";
import { type LessonPlayerState } from "./lesson-player-state";
import { type PlayableLibraryStep } from "./lesson-player-types";
import { LessonRecap, useScreenRecap } from "./lesson-recap";

function LessonOutline() {
  const t = useExtracted();
  const { state } = useLessonPlayer();
  const { questions, rows } = getLessonOutline(state);

  return (
    <ListGroup aria-label={t("Outline")} role="list">
      {rows.map((row) => (
        <ListRow
          aria-current={row.state === "current" ? "step" : undefined}
          key={row.id}
          role="listitem"
        >
          <ListRowLeading>
            <span className="text-faint w-4 font-mono text-xs tabular-nums">{row.number}</span>
          </ListRowLeading>
          <ListRowBody>
            <ListRowContent>
              <ListRowTitle className={cn(row.state === "read" && "text-muted-foreground")}>
                <LessonRichText text={row.title} />
                {row.state === "read" && <span className="sr-only">{t(", read")}</span>}
              </ListRowTitle>
            </ListRowContent>
            {row.state === "read" && (
              <ListRowTrailing>
                <CheckIcon aria-hidden="true" className="text-faint size-3.5" />
              </ListRowTrailing>
            )}
          </ListRowBody>
        </ListRow>
      ))}

      {questions > 0 && (
        <ListRow role="listitem">
          <ListRowLeading>
            <CircleHelpIcon aria-hidden="true" className="text-muted-foreground size-4" />
          </ListRowLeading>
          <ListRowContent>
            <ListRowTitle className="text-muted-foreground">
              {t(
                "{count, plural, one {# quick question at the end} other {# quick questions at the end}}",
                { count: questions },
              )}
            </ListRowTitle>
          </ListRowContent>
        </ListRow>
      )}
    </ListGroup>
  );
}

/** The tick takes the number's place, as on a course's page, so no title moves when it comes. */
function ScreenRow({ row: { id, number, state, title } }: { row: OutlineRow }) {
  const t = useExtracted();
  const { actions } = useLessonPlayer();
  const isRead = state === "read";

  return (
    <ListRowButton
      aria-current={state === "current" ? "step" : undefined}
      chevron={false}
      onClick={() => actions.pickScreen(id)}
    >
      <ListRowLeading>
        {isRead ? (
          <CheckIcon aria-hidden="true" className="text-faint size-4" />
        ) : (
          <span className="text-faint w-4 font-mono text-xs tabular-nums">{number}</span>
        )}
      </ListRowLeading>
      <ListRowBody>
        <ListRowContent>
          <ListRowTitle
            className={cn("line-clamp-2 font-normal", isRead && "text-muted-foreground")}
          >
            {title}
            {isRead && <span className="sr-only">{t(", read")}</span>}
          </ListRowTitle>
        </ListRowContent>
      </ListRowBody>
    </ListRowButton>
  );
}

/** The screens someone had in front of them, those before where they left off included. */
function useShownScreens({ passed, position, queue }: LessonPlayerState): readonly string[] {
  const [shown, setShown] = useState<readonly string[]>(passed);
  const id = queue[position];

  if (id && !shown.includes(id)) {
    setShown([...shown, id]);
  }

  return shown;
}

/**
 * At a desk someone goes back and forth between a company's lesson and its product, so every screen
 * stays in sight beside the open one, and opens with a press.
 */
function PageLessonAside() {
  const { state } = useLessonPlayer();
  const shown = useShownScreens(state);
  const { lesson, slots } = useLessonPlayerConfig();

  return (
    <TaskAside
      label={lesson.title}
      title={
        <span className="flex flex-col gap-1" lang={lesson.language}>
          {slots.partOf && (
            <span className="text-muted-foreground text-sm font-normal tracking-normal">
              {slots.partOf}
            </span>
          )}
          {lesson.title}
        </span>
      }
    >
      <div className="flex flex-col gap-4">
        <ListGroup as="ol" lang={lesson.language}>
          {getScreenRows({ language: lesson.language, shown, state }).map((row) => (
            <li key={row.id}>
              <ScreenRow row={row} />
            </li>
          ))}
        </ListGroup>
        {slots.asideEnd}
      </div>
    </TaskAside>
  );
}

function useShowsOutline(step: PlayableLibraryStep): boolean {
  const { outline } = useLessonPlayerConfig();
  return outline && !isLanguageStep(step) && isReadStep(step);
}

function ScreenAside({ step }: { step: PlayableLibraryStep }) {
  const t = useExtracted();
  const { folded, mark, recap, recapTitle } = useScreenRecap();
  const showsOutline = useShowsOutline(step);

  return (
    <TaskAside
      label={t("Help with this screen")}
      meta={<TutorConversationLink />}
      title={
        (recap && (
          <span className={folded ? "question-spread:hidden" : undefined}>{recapTitle}</span>
        )) ||
        (showsOutline && t("Outline")) ||
        undefined
      }
    >
      {recap && <LessonRecap folded={folded} mark={mark} step={recap.step} />}
      {showsOutline && (
        <TaskAsideContent className="with-aside:group-data-aside/task:pt-0">
          <LessonOutline />
        </TaskAsideContent>
      )}
      <TutorDock />
    </TaskAside>
  );
}

export function BuddyAside() {
  const t = useExtracted();

  return (
    <TaskAside label={t("Help with this screen")}>
      <TutorDock />
    </TaskAside>
  );
}

export function LessonAside() {
  const t = useExtracted();
  const { isPageLesson, lesson } = useLessonPlayerConfig();
  const { screen, state } = useLessonPlayer();

  if (isPageLesson) {
    return <PageLessonAside />;
  }

  if (state.phase === "completed" && lesson.summary) {
    return (
      <TaskAside label={t("Lesson map")} title={t("Lesson map")}>
        <LessonMap drawing={lesson.drawing} map={lesson.summary} title={lesson.title} />
      </TaskAside>
    );
  }

  if (state.phase === "map" || state.phase === "completed") {
    return <BuddyAside />;
  }

  if (!screen.step) {
    return <TaskAside label={t("Help with this screen")} />;
  }

  return <ScreenAside step={screen.step} />;
}
