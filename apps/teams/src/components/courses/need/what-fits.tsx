"use client";

import { useCompany } from "@/components/app/company-context";
import { useLanguageName } from "@/components/given/given-title";
import { getCompanyPath } from "@/lib/company-paths";
import { fromDraft } from "@/lib/draft-param";
import { getLanguagePath, getLibraryCoursePath } from "@/lib/library-paths";
import { getReadyLawPath } from "@/lib/required-paths";
import { getCoursePath } from "@/lib/training-paths";
import { type LessonIcon } from "@zoonk/core/library/icons/lesson-icon-contract";
import { type Fit } from "@zoonk/core/teams/library/fit";
import { type Sorted } from "@zoonk/core/teams/trainings/sort-need";
import { type Ground, getGround } from "@zoonk/learn/_components/ground";
import { LessonPicture } from "@zoonk/learn/_components/lesson-picture";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { LearnLink } from "@zoonk/learn/learn-link";
import { getSticker } from "@zoonk/learn/stickers/stickers";
import { buttonVariants } from "@zoonk/ui/components/button";
import { LanguageFlag } from "@zoonk/ui/components/language-flag";
import { useExtracted } from "next-intl";
import { useMemo } from "react";
import { LessonsSection } from "../lessons-section";
import { readCarriedFit } from "./carried-fit";

type Shown = {
  /** Of ours, what it holds. */
  chapterIds?: readonly string[];
  ground: Ground;
  href: string;
  id: string;
  isTheirs: boolean;
  language?: string;
  picture: LessonIcon | null;
  title: string;
};

const PICTURE_SIZE = 72;

function useShown({
  company,
  fits,
  sorted,
  trainingId,
}: {
  company: string;
  fits: readonly Fit[];
  sorted: Sorted | null;
  trainingId: string;
}): Shown[] {
  const color = useCompany()?.current.color;
  const nameOf = useLanguageName();

  const toShown = (fit: Fit): Shown => {
    const { picture, title } = fit;

    switch (fit.kind) {
      case "yours":
        return {
          chapterIds: fit.chapterIds,
          ground: { company: color },
          href: getCoursePath({ company, trainingId: fit.trainingId }),
          id: fit.trainingId,
          isTheirs: true,
          picture,
          title,
        };
      case "law":
        return {
          ground: "neutral",
          href: fromDraft(getReadyLawPath(company, fit.cardId), trainingId),
          id: fit.cardId,
          isTheirs: false,
          picture,
          title,
        };
      case "library":
        return {
          chapterIds: fit.chapterIds,
          ground: "learn",
          href: fromDraft(
            getLibraryCoursePath({ chapterId: fit.chapterId, company, isChapter: fit.isChapter }),
            trainingId,
          ),
          id: fit.chapterId,
          isTheirs: false,
          picture: picture ?? getSticker("open book"),
          title,
        };
      default:
        return fit satisfies never;
    }
  };

  const said: (Shown | false)[] = [
    sorted?.way === "language" &&
      sorted.language !== null && {
        ground: "learn",
        href: getCompanyPath(company, getLanguagePath(sorted.language)),
        id: sorted.language,
        isTheirs: false,
        language: sorted.language,
        picture: null,
        title: nameOf(sorted.language),
      },
    sorted?.way === "conversation" && {
      ground: "conversation",
      href: getCompanyPath(company, "/practice/make"),
      id: "conversation",
      isTheirs: false,
      picture: getSticker("speech bubble"),
      title: sorted.title,
    },
    sorted?.way === "law" &&
      sorted.law !== null &&
      toShown(
        sorted.law.trainingId
          ? {
              chapterIds: [],
              kind: "yours",
              picture: null,
              title: sorted.law.title,
              trainingId: sorted.law.trainingId,
            }
          : { cardId: sorted.law.cardId, kind: "law", picture: null, title: sorted.law.title },
      ),
    sorted !== null && sorted.library !== null && toShown(sorted.library),
  ];

  const found = fits.map((fit) => toShown(fit));

  // What the sentence was said to be is from before they took it, so one of these may hold all of it by now.
  const isFound = ({ chapterIds = [], id }: Shown) =>
    found.some(
      (one) =>
        one.id === id ||
        (chapterIds.length > 0 &&
          chapterIds.every((chapterId) => one.chapterIds?.includes(chapterId))),
    );

  return [...found, ...said.filter((one) => one !== false).filter((one) => !isFound(one))].slice(
    0,
    2,
  );
}

function FitCard({ fit: { ground, href, language, picture, title } }: { fit: Shown }) {
  const t = useExtracted();
  const { className, style } = getGround(ground);

  return (
    <div
      className={`flex items-center gap-4 rounded-xl p-5 ${className ?? ""}`}
      data-slot="fit-card"
      style={style}
    >
      {language ? (
        <LanguageFlag className="w-14 shrink-0" language={language} />
      ) : (
        <LessonPicture
          className="text-muted-foreground size-18 shrink-0"
          picture={picture}
          size={PICTURE_SIZE}
        />
      )}
      <span className="long-words min-w-0 flex-1 text-base font-semibold text-pretty wrap-anywhere">
        {title}
      </span>
      <LearnLink
        className={buttonVariants({ className: "bg-background", size: "lg", variant: "outline" })}
        href={href}
      >
        {t({
          description: "[open-action] Opens a course a company has already, beside its name.",
          message: "Open",
        })}
        <span className="sr-only">{title}</span>
      </LearnLink>
    </div>
  );
}

/** What's there already for what they typed. `children` is the new one, which stands alone where nothing fits. */
export function WhatFits({
  children,
  company,
  fits,
  trainingId,
}: {
  children: React.ReactNode;
  company: string;
  fits: readonly Fit[];
  trainingId: string;
}) {
  const t = useExtracted();
  const sorted = useMemo(() => readCarriedFit(trainingId), [trainingId]);
  const shown = useShown({ company, fits, sorted, trainingId });
  const [first] = shown;

  if (!first) {
    return <LessonsSection>{children}</LessonsSection>;
  }

  return (
    <div className="grid items-start gap-9 lg:grid-cols-[20rem_minmax(0,1fr)] lg:gap-x-10">
      <PageSection>
        <PageSectionTitle>
          {first.isTheirs
            ? t({
                description:
                  "Over a course a company has already, for what somebody just asked for.",
                message: "You have this one",
              })
            : t({
                description:
                  "Over a course Zoonk has ready, for what somebody at a company just asked for.",
                message: "We have this one",
              })}
        </PageSectionTitle>
        {shown.map((fit) => (
          <FitCard fit={fit} key={fit.id} />
        ))}
      </PageSection>
      <PageSection>
        <PageSectionTitle>
          {t({
            description:
              "Over the lessons of a new course, beside one that's there already for the same need.",
            message: "Or make a new one",
          })}
        </PageSectionTitle>
        {children}
      </PageSection>
    </div>
  );
}
