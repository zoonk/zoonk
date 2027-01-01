"use client";

import {
  ListGroup,
  ListRow,
  ListRowBody,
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
import { TutorConversationLink, TutorDock } from "../questions/tutor-dock";
import { LessonMap } from "./_components/lesson-map";
import { getLessonOutline } from "./_utils/lesson-aside";
import { isLanguageStep, isReadStep } from "./_utils/lesson-steps";
import { useLessonPlayer, useLessonPlayerConfig } from "./lesson-player-context";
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
  const { companyScreens, lesson } = useLessonPlayerConfig();
  const { screen, state } = useLessonPlayer();

  if (companyScreens) {
    return <companyScreens.Aside />;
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
