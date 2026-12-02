"use client";

import { type ChapterLessonView } from "@zoonk/core/view-models/chapter/chapter-contract";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { DetailHero, DetailHeroText, DetailTitle } from "@zoonk/ui/components/detail";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { DETAIL_PRIMARY_CLASS, DetailContinueLink } from "../_components/detail-page";
import { EnterButton, EnterLink } from "../_components/enter-button";
import { getPlanLessons } from "../_components/lesson-list";
import { PracticeOutcomeMessage } from "../_components/practice-outcome-message";
import { DoneMark } from "../_components/status-mark";
import { useFormatDuration } from "../_utils/time-format";
import { usePracticeRun } from "../_utils/use-practice-run";
import { ContentFeedbackMenu } from "../feedback/content-feedback-menu";
import { LearnPageBar } from "../shell/learn-bar";
import { DayMeter, type DaySegmentState } from "../today/day-segments";
import { useChapterScreen } from "./chapter-context";

function ChapterProgress() {
  const t = useExtracted();
  const formatDuration = useFormatDuration();
  const { chapter } = useChapterScreen();
  const lessons = getPlanLessons(chapter.lessons);
  const minutes = lessons.reduce((sum, lesson) => sum + lesson.minutes, 0);
  const done = lessons.filter((lesson) => lesson.state === "done").length;
  const finished = lessons.length > 0 && done === lessons.length;

  return (
    <div className="flex flex-col gap-2 pt-3" data-slot="chapter-progress">
      <DayMeter
        label={t("{done, number} of {total, number} lessons done", { done, total: lessons.length })}
        parts={lessons.map((lesson) => ({ id: lesson.lessonId, state: getLessonPart(lesson) }))}
      />
      <p className="text-muted-foreground flex items-center justify-between gap-3 font-mono text-xs tabular-nums">
        <span className={cn("flex items-center gap-1.5", finished && "text-success")}>
          {finished && <DoneMark />}
          {t("Chapter {number, number}", { number: chapter.chapter.position })}
          {finished && <span className="sr-only">{t("Done")}</span>}
        </span>
        {minutes > 0 && <span>{formatDuration(minutes)}</span>}
      </p>
    </div>
  );
}

function getLessonPart(lesson: ChapterLessonView): DaySegmentState {
  if (lesson.state === "done") {
    return "done";
  }

  return lesson.state === "next" ? "current" : "ahead";
}

export function ChapterHeader() {
  const { chapter } = useChapterScreen();

  return (
    <DetailHero>
      <DetailHeroText>
        <DetailTitle>{chapter.chapter.title}</DetailTitle>
        <ChapterProgress />
      </DetailHeroText>
    </DetailHero>
  );
}

/** A finished chapter's way on: the plan's next chapter, and practice beside it. */
function DoneBar({ nextChapterId }: { nextChapterId: string | null }) {
  const t = useExtracted();
  const { actions, hrefs } = useChapterScreen();
  const { isPending, outcome, practice } = usePracticeRun(actions.practice);

  return (
    <BottomBar
      note={
        <PracticeOutcomeMessage
          nothingToPractice={t("Nothing to practice in this chapter yet.")}
          outcome={outcome}
        />
      }
    >
      <BottomBarActions>
        {nextChapterId ? (
          <>
            <Button
              busy={isPending}
              className="min-w-0 flex-none px-5"
              onClick={practice}
              size="lg"
              variant="outline"
            >
              {t("Practice")}
            </Button>
            <EnterLink
              className={DETAIL_PRIMARY_CLASS}
              href={`${hrefs.chapterBasePath}/${nextChapterId}`}
              size="lg"
            >
              {t("Next chapter")}
            </EnterLink>
          </>
        ) : (
          <EnterButton
            busy={isPending}
            className={DETAIL_PRIMARY_CLASS}
            onClick={practice}
            size="lg"
          >
            {t("Practice")}
          </EnterButton>
        )}
      </BottomBarActions>
    </BottomBar>
  );
}

/** Every lesson the plan counts here is done, so the bar offers the way on instead. */
export function useChapterFinished(): boolean {
  const { chapter } = useChapterScreen();
  const lessons = getPlanLessons(chapter.lessons);
  return lessons.length > 0 && lessons.every((lesson) => lesson.state === "done");
}

export function ChapterBottomBar() {
  const { chapter, hrefs } = useChapterScreen();
  const finished = useChapterFinished();
  const lessons = getPlanLessons(chapter.lessons);
  const next = lessons.find((lesson) => lesson.state === "next");

  if (finished) {
    return <DoneBar nextChapterId={chapter.nextChapterId} />;
  }

  if (!next) {
    return null;
  }

  return (
    <BottomBar>
      <BottomBarActions>
        <DetailContinueLink
          href={`${hrefs.lessonBasePath}/${next.lessonId}`}
          lessonWritten={next.written}
          started={lessons.some((lesson) => lesson.state === "done")}
        />
      </BottomBarActions>
    </BottomBar>
  );
}

export function ChapterBar() {
  const t = useExtracted();
  const { ask, chapter, hrefs } = useChapterScreen();

  return (
    <LearnPageBar
      back={{ href: hrefs.back, label: hrefs.backLabel ?? t("Plan") }}
      title={chapter.chapter.title}
    >
      {ask}
      <ContentFeedbackMenu
        label={t("Chapter options")}
        screen="chapter"
        target={{ contentId: chapter.chapter.chapterId, contentKind: "chapter" }}
      />
    </LearnPageBar>
  );
}
