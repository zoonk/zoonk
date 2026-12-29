"use client";

import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { DetailHero, DetailHeroText, DetailTitle } from "@zoonk/ui/components/detail";
import { useExtracted } from "next-intl";
import { DetailContinueLink } from "../_components/detail-page";
import { FinishedBar } from "../_components/finished-bar";
import { getPlanLessons } from "../_components/lesson-list";
import { LessonsMeter, isEveryLessonDone } from "../_components/lessons-meter";
import { ContentFeedbackMenu } from "../feedback/content-feedback-menu";
import { LearnPageBar } from "../shell/learn-bar";
import { useChapterScreen } from "./chapter-context";

export function ChapterHeader() {
  const t = useExtracted();
  const { chapter } = useChapterScreen();

  return (
    <DetailHero>
      <DetailHeroText>
        <DetailTitle>{chapter.chapter.title}</DetailTitle>
        <LessonsMeter
          lessons={chapter.lessons}
          place={t("Chapter {number, number}", { number: chapter.chapter.position })}
        />
      </DetailHeroText>
    </DetailHero>
  );
}

export function ChapterBottomBar() {
  const t = useExtracted();
  const { actions, ask, chapter, hrefs } = useChapterScreen();
  const lessons = getPlanLessons(chapter.lessons);
  const next = lessons.find((lesson) => lesson.state === "next");

  if (isEveryLessonDone(chapter.lessons)) {
    return (
      <FinishedBar
        ask={ask}
        next={
          chapter.nextChapterId
            ? {
                href: `${hrefs.chapterBasePath}/${chapter.nextChapterId}`,
                label: t("Next chapter"),
              }
            : null
        }
        nothingToPractice={t("Nothing to practice in this chapter yet.")}
        onPractice={actions.practice}
      />
    );
  }

  if (!next && !ask) {
    return null;
  }

  return (
    <BottomBar>
      <BottomBarActions ask={ask}>
        {next && (
          <DetailContinueLink
            href={`${hrefs.lessonBasePath}/${next.lessonId}`}
            lessonWritten={next.written}
            started={lessons.some((lesson) => lesson.state === "done")}
          />
        )}
      </BottomBarActions>
    </BottomBar>
  );
}

export function ChapterBar() {
  const t = useExtracted();
  const { chapter, hrefs } = useChapterScreen();

  return (
    <LearnPageBar
      back={{ href: hrefs.back, label: hrefs.backLabel ?? t("All stages") }}
      title={chapter.chapter.title}
    >
      <ContentFeedbackMenu
        label={t("Chapter options")}
        screen="chapter"
        target={{ contentId: chapter.chapter.chapterId, contentKind: "chapter" }}
      />
    </LearnPageBar>
  );
}
