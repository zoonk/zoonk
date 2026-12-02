"use client";

import { type LanguageUnitView } from "@zoonk/core/view-models/language/language-view-contract";
import { Badge } from "@zoonk/ui/components/badge";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { DetailHero, DetailHeroText, DetailTitle } from "@zoonk/ui/components/detail";
import { useExtracted } from "next-intl";
import { DetailContinueLink } from "../../_components/detail-page";
import { FinishedBar } from "../../_components/finished-bar";
import { LessonsMeter, isEveryLessonDone } from "../../_components/lessons-meter";
import { type AreaPracticeOutcome } from "../../_utils/use-practice-run";
import { ContentFeedbackMenu } from "../../feedback/content-feedback-menu";
import { LearnPageBar } from "../../shell/learn-bar";

export function UnitHeader({ view }: { view: LanguageUnitView }) {
  const t = useExtracted();
  const { position } = view.unit;

  return (
    <DetailHero>
      <DetailHeroText>
        <DetailTitle>{view.unit.title}</DetailTitle>
        <LessonsMeter
          chip={
            <Badge className="font-mono" variant="outline">
              {view.unit.levelRange}
            </Badge>
          }
          lessons={view.lessons}
          place={position === null ? null : t("Unit {position, number}", { position })}
        />
      </DetailHeroText>
    </DetailHero>
  );
}

export function UnitBottomBar({
  lessonHref,
  onPractice,
  unitHref,
  view,
}: {
  lessonHref: (lessonId: string) => string;
  onPractice: () => Promise<AreaPracticeOutcome>;
  unitHref: (chapterId: string) => string;
  view: LanguageUnitView;
}) {
  const t = useExtracted();
  const { lessons } = view;
  const next = lessons.find((lesson) => lesson.state === "next");
  const { nextChapterId } = view.unit;

  if (isEveryLessonDone(lessons)) {
    return (
      <FinishedBar
        next={nextChapterId ? { href: unitHref(nextChapterId), label: t("Next unit") } : null}
        nothingToPractice={t("Nothing to practice in this unit yet.")}
        onPractice={onPractice}
      />
    );
  }

  if (!next) {
    return null;
  }

  return (
    <BottomBar>
      <BottomBarActions>
        <DetailContinueLink
          href={lessonHref(next.lessonId)}
          lessonWritten={next.written}
          started={lessons.some((lesson) => lesson.done)}
        />
      </BottomBarActions>
    </BottomBar>
  );
}

export function UnitBar({
  backHref,
  children,
  view,
}: {
  backHref: string;
  children?: React.ReactNode;
  view: LanguageUnitView;
}) {
  const t = useExtracted();

  return (
    <LearnPageBar back={{ href: backHref, label: t("Plan") }} title={view.unit.title}>
      {children}
      <ContentFeedbackMenu
        label={t("Unit options")}
        screen="unit"
        target={{ contentId: view.unit.chapterId, contentKind: "chapter" }}
      />
    </LearnPageBar>
  );
}
