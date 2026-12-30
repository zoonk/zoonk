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
import { StillPicture } from "@zoonk/player/lesson/_components/still-picture";
import { CompanyMain } from "./company-main";
import { useFinishedLessons } from "./finished-lessons";
import { FinishedMark } from "./lesson-card";
import { getLessonHref } from "./lesson-href";

const WIDTHS = { computer: 480, phone: "screen" } as const;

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

/** A few lessons that go in order, each a press away, with a check on what this device finished. */
export function SeriesScreen({
  course: { cover, lessons, slug, title },
  home,
  isInApp = false,
}: {
  course: Pick<CompanyCourse, "cover" | "lessons" | "slug" | "title">;
  home: string;
  /** In the app's frame, whose bar over it already leads back. */
  isInApp?: boolean;
}) {
  const finished = useFinishedLessons();

  return (
    <CompanyMain
      className="grid max-w-240 content-start gap-6 pt-2 lg:grid-cols-2 lg:gap-14"
      isInApp={isInApp}
    >
      {cover && <StillPicture isMain picture={cover} widths={WIDTHS} />}
      <div className="flex min-w-0 flex-col gap-6">
        <PageTitle>{title}</PageTitle>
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
