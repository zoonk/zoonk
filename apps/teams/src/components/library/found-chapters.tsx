"use client";

import { Give } from "@/components/give/give";
import { useLanguageName } from "@/components/given/given-title";
import { type FoundChapter } from "@/lib/actions/library-actions";
import { getCompanyPath } from "@/lib/company-paths";
import { getLibraryChapterPath } from "@/lib/library-paths";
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
import { RowChevron } from "@zoonk/ui/components/row-chevron";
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
        <ListRowContent className="py-2.5">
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

/** The chapters zoonk.com has on it, and always the way to one of their own. */
export function FoundChapters({
  chapters,
  company,
  words,
}: {
  chapters: readonly FoundChapter[];
  company: string;
  words: string;
}) {
  const t = useExtracted();

  return (
    <PageSection>
      <ListGroup>
        {chapters.map(({ course, id, lessons, title }) => (
          <ListRowLink
            end={
              <ListRowTrailing>
                {t("{count, plural, one {# lesson} other {# lessons}}", { count: lessons })}
                <RowChevron />
              </ListRowTrailing>
            }
            href={getLibraryChapterPath({ chapterId: id, company })}
            key={id}
          >
            <ListRowIcon>
              <BookOpenIcon />
            </ListRowIcon>
            <ListRowContent className="py-2.5">
              <ListRowTitle>{title}</ListRowTitle>
              <ListRowDescription>{course.title}</ListRowDescription>
            </ListRowContent>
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
