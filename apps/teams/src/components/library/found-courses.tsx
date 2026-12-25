"use client";

import { Give } from "@/components/give/give";
import { useLanguageName } from "@/components/given/given-title";
import { type FoundCourse } from "@/lib/actions/library-actions";
import { getCompanyPath } from "@/lib/company-paths";
import { getLibraryCoursePath } from "@/lib/library-paths";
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
import { BookOpenIcon, LanguagesIcon, PenLineIcon } from "lucide-react";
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
  courses,
  company,
  words,
}: {
  courses: readonly FoundCourse[];
  company: string;
  words: string;
}) {
  const t = useExtracted();

  return (
    <PageSection>
      <ListGroup>
        {courses.map(({ chapter, chapterId, chapters, id, title }) => (
          <ListRowLink href={getLibraryCoursePath({ chapterId, company })} key={id}>
            <ListRowIcon>
              <BookOpenIcon />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>{title}</ListRowTitle>
              {chapter && <ListRowDescription>{chapter}</ListRowDescription>}
            </ListRowContent>
            <ListRowTrailing>
              {t("{count, plural, one {# chapter} other {# chapters}}", { count: chapters })}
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
