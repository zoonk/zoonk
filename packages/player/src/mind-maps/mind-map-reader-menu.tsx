"use client";

import { TaskHeaderMenu } from "@zoonk/learn/_components/task-header";
import { LearnLink } from "@zoonk/learn/learn-link";
import { TaskStudyBlockSkipItem } from "@zoonk/learn/session/study-block-skip-menu";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { BookOpenIcon, CircleCheckIcon, ListIcon, RotateCcwIcon } from "lucide-react";
import { useExtracted } from "next-intl";

export type MindMapReaderHrefs = { chapter: string; exit: string; lesson: string };

export type MapReviewFinish = { busy: boolean; run: () => void };

export function MindMapReaderMenu({
  chapterId,
  hrefs,
  isFirst,
  lessonId,
  onFinish,
  onRestart,
}: {
  chapterId: string;
  hrefs: MindMapReaderHrefs;
  isFirst: boolean;
  lessonId: string | null;
  onFinish: MapReviewFinish | null;
  onRestart: () => void;
}) {
  const t = useExtracted();

  return (
    <TaskHeaderMenu>
      {onFinish && (
        <DropdownMenuItem disabled={onFinish.busy} onClick={onFinish.run}>
          <CircleCheckIcon aria-hidden="true" />
          {t("Finish review")}
        </DropdownMenuItem>
      )}

      <DropdownMenuItem disabled={isFirst} onClick={onRestart}>
        <RotateCcwIcon aria-hidden="true" />
        {t("Start from the first map")}
      </DropdownMenuItem>

      <DropdownMenuItem render={<LearnLink href={`${hrefs.chapter}/${chapterId}`} />}>
        <ListIcon aria-hidden="true" />
        {t("Open chapter")}
      </DropdownMenuItem>

      {lessonId && (
        <DropdownMenuItem render={<LearnLink href={`${hrefs.lesson}/${lessonId}`} />}>
          <BookOpenIcon aria-hidden="true" />
          {t("Open lesson")}
        </DropdownMenuItem>
      )}
      <TaskStudyBlockSkipItem />
    </TaskHeaderMenu>
  );
}
