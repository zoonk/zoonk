"use client";

import {
  ListGroup,
  ListRowBody,
  ListRowButton,
  ListRowContent,
  ListRowLeading,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { TaskAside } from "@zoonk/learn/_components/task-layout";
import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { getScreenRows } from "./_utils/company-screen-names";
import { type OutlineRow } from "./_utils/lesson-aside";
import { useLessonPlayer, useLessonPlayerConfig } from "./lesson-player-context";
import { type LessonPlayerState } from "./lesson-player-state";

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
export function CompanyAside() {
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
