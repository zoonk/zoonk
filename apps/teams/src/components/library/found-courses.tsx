"use client";

import { Give } from "@/components/give/give";
import { useLanguageName } from "@/components/given/given-title";
import { useNoCourseLabel } from "@/components/required/no-course";
import { type FoundInLibrary } from "@/lib/actions/library-actions";
import { getCompanyPath } from "@/lib/company-paths";
import { getLibraryCoursePath } from "@/lib/library-paths";
import { getLawCoursePath } from "@/lib/required-paths";
import { NEW_COURSE_PATH } from "@/lib/training-paths";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection } from "@zoonk/learn/_components/page";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { BookOpenIcon, LanguagesIcon, PenLineIcon, ShieldCheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { carryNeed } from "./carried-need";

/** A language is learned at each person's own level, on their own Zoonk, so it's given whole. */
export function FoundLanguage({
  company,
  language,
  mayGive,
  today,
}: {
  company: string;
  language: SupportedLocale;
  mayGive: boolean;
  today: Date;
}) {
  const t = useExtracted();
  const title = useLanguageName()(language);

  return (
    <ListGroup>
      <ListRow className="items-center">
        <ListRowIcon>
          <LanguagesIcon />
        </ListRowIcon>
        <ListRowContent>
          <ListRowTitle>{title}</ListRowTitle>
          <ListRowDescription>
            {t({
              description: "Under a language: how people at a company learn it.",
              message: "Each person learns it on their own Zoonk",
            })}
          </ListRowDescription>
        </ListRowContent>
        {mayGive && (
          <Give
            company={company}
            from={{ what: { thing: { kind: "language", language }, title } }}
            today={today}
          />
        )}
      </ListRow>
    </ListGroup>
  );
}

export function FoundCourses({
  company,
  found: { courses, laws },
  words,
}: {
  company: string;
  found: FoundInLibrary;
  words: string;
}) {
  const t = useExtracted();

  const noCourse = useNoCourseLabel();

  const toLessons = (count: number) =>
    t("{count, plural, one {# lesson} other {# lessons}}", { count });

  return (
    <PageSection>
      <ListGroup>
        {laws.map((law) => (
          <ListRowLink href={getLawCoursePath(company, law)} key={law.cardId}>
            <ListRowIcon>
              <ShieldCheckIcon />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>{law.title}</ListRowTitle>
            </ListRowContent>
            <ListRowTrailing>
              {law.taught === "here" ? law.lessons && toLessons(law.lessons) : noCourse(law.taught)}
            </ListRowTrailing>
          </ListRowLink>
        ))}
        {courses.map(({ chapter, chapterId, chapters, id, title }) => (
          <ListRowLink
            href={getLibraryCoursePath({ chapterId, company, isChapter: chapter !== null })}
            key={id}
          >
            <ListRowIcon>
              <BookOpenIcon />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>{chapter?.title ?? title}</ListRowTitle>
              {chapter && <ListRowDescription>{title}</ListRowDescription>}
            </ListRowContent>
            <ListRowTrailing>
              {chapter
                ? toLessons(chapter.lessons)
                : t("{count, plural, one {# chapter} other {# chapters}}", { count: chapters })}
            </ListRowTrailing>
          </ListRowLink>
        ))}
        <ListRowLink
          href={getCompanyPath(company, NEW_COURSE_PATH)}
          onClick={() => carryNeed(words)}
        >
          <ListRowIcon>
            <PenLineIcon />
          </ListRowIcon>
          <ListRowContent>
            <ListRowTitle>{t("Write a course of your own")}</ListRowTitle>
          </ListRowContent>
        </ListRowLink>
      </ListGroup>
    </PageSection>
  );
}
