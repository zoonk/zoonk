"use client";

import { type CompanyCourse } from "@zoonk/core/brands/lessons/company-course";
import {
  ListGroup,
  ListRowContent,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageTitle } from "@zoonk/learn/_components/page";
import { LessonCoverPicture } from "@zoonk/player/lesson/_components/lesson-cover-picture";
import { CompanyMain } from "./company-main";
import { useFinishedLessons } from "./finished-lessons";
import { getLessonHref } from "./lesson-href";
import { FinishedMark } from "./lesson-row";

const PHOTO_WIDTH = 64;

function SeriesRow({
  href,
  isFinished,
  place,
  title,
}: {
  href: string;
  isFinished: boolean;
  place: number;
  title: string;
}) {
  return (
    <ListRowLink className="gap-4" href={href}>
      <ListRowLeading className="text-muted-foreground w-4 justify-end font-mono text-sm tabular-nums">
        {place}
      </ListRowLeading>
      <ListRowContent className="py-3">
        <ListRowTitle className="text-base font-normal">{title}</ListRowTitle>
      </ListRowContent>
      {isFinished && <FinishedMark className="flex items-center" />}
    </ListRowLink>
  );
}

export function SeriesScreen({
  course: { cover, lessons, slug, title },
  home,
  isInApp = false,
}: {
  course: Pick<CompanyCourse, "cover" | "lessons" | "slug" | "title">;
  home: string;
  isInApp?: boolean;
}) {
  const finished = useFinishedLessons();

  return (
    <CompanyMain className={isInApp ? "pt-2" : "pt-3 lg:pt-6"} isInApp={isInApp} measure="column">
      <div className="flex min-w-0 flex-col gap-6 lg:gap-8">
        <div className="flex items-center gap-4 lg:gap-5">
          <LessonCoverPicture
            className={cover.picture ? "size-14 lg:size-16" : "size-8"}
            cover={cover}
            width={PHOTO_WIDTH}
          />
          <PageTitle>{title}</PageTitle>
        </div>
        <ListGroup as="ol">
          {lessons.map((lesson, index) => (
            <li key={lesson.id}>
              <SeriesRow
                href={getLessonHref({ courseSlug: slug, home, place: index + 1 })}
                isFinished={finished.has(lesson.id)}
                place={index + 1}
                title={lesson.title}
              />
            </li>
          ))}
        </ListGroup>
      </div>
    </CompanyMain>
  );
}
