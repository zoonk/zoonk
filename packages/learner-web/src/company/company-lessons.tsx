"use client";

import {
  type BrandCourse,
  type BrandProductSummary,
  type BrandTopic,
} from "@zoonk/core/brands/directory/contract";
import { type CompanyCourse } from "@zoonk/core/brands/lessons/company-course";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useParams } from "next/navigation";
import { useDeferredValue, useMemo, useState } from "react";
import { AskCompany, SendToCompany } from "./ask-company";
import { CourseTopics } from "./course-topics";
import {
  COURSES_WITH_TOPICS,
  LESSONS_WITH_FINDER,
  findCourses,
  indexCourses,
  listCourseTopics,
} from "./find-courses";
import { type FinderEntry, toFinderEntries } from "./finder-entries";
import { FinderField } from "./finder-field";
import { LessonList } from "./lesson-list";
import { CourseRow, LessonRow } from "./lesson-row";
import { ProductPictures } from "./product-pictures";
import { NoLessons } from "./profile-empties";
import { StartOnZoonk } from "./start-on-zoonk";
import { TitleColumn, TitleRows } from "./title-rows";
import { useFoundKeys } from "./use-found-keys";
import { useLessonWords } from "./use-lesson-words";

type Page = {
  color: string | null;
  /** Who what's asked goes to, or null for a company that isn't here to read it. */
  company: { name: string; slug: string } | null;
  courses: readonly BrandCourse[];
  home: string;
  isUnclaimed?: boolean;
  lessons: readonly CompanyCourse[];
  products: readonly BrandProductSummary[];
  topics: readonly BrandTopic[];
  /** Its own website, such as `acme.com`, where someone goes when it teaches nothing yet. */
  website: string | null;
};

function useOpenTopic(topics: readonly { id: string; slug: string }[]): string | null {
  const { topic } = useParams<{ topic?: string }>();

  // The browser's own address has the slug encoded, and the server's can have it as written.
  const open = topics.find(({ slug }) => [slug, encodeURIComponent(slug)].includes(topic ?? ""));

  return open?.id ?? null;
}

function NothingYet({ home, products, website }: Page) {
  const t = useExtracted();

  return products.length > 0 ? (
    <div className="flex flex-col gap-8">
      <ProductPictures home={home} products={products} />
      {website && (
        // oxlint-disable-next-line zoonk/main-action-in-bar -- With no lesson yet, its website is all the page leads to, and it stands under the products it sells.
        <a
          className={cn(buttonVariants({ size: "lg" }), "w-full sm:w-auto sm:self-start")}
          href={`https://${website}`}
          rel="noopener"
        >
          {t({
            description:
              "The main button on the page of a company that teaches nothing yet: opens its own website. {website} is like “acme.com”.",
            message: "Visit {website}",
            values: { website },
          })}
        </a>
      )}
    </div>
  ) : (
    <NoLessons />
  );
}

type FoundEntry = { entry: FinderEntry; id: string; line: string | null };

const toFound = (entry: FinderEntry, line: string | null = null): FoundEntry => ({
  entry,
  id: entry.id,
  line,
});

function Found({
  color,
  found,
  home,
}: Pick<Page, "color" | "home"> & { found: readonly FoundEntry[] }) {
  const productCount = new Set(found.map(({ entry }) => entry.course.product.id)).size;

  const hasPhotos = found.some(
    ({ entry }) => entry.kind === "zoonk" || entry.course.cover.picture !== null,
  );

  return (
    <TitleRows hasPhotos={hasPhotos} items={found}>
      {({ entry, line }) =>
        entry.kind === "zoonk" ? (
          <CourseRow color={color} course={entry.course} home={home} />
        ) : (
          <LessonRow
            course={entry.course}
            group={productCount > 1 ? entry.course.product.name : undefined}
            hasPhotos={hasPhotos}
            home={home}
            lesson={entry.lesson}
            line={line}
          />
        )
      }
    </TitleRows>
  );
}

function NothingFound({
  company,
  isUnclaimed,
  words,
}: Pick<Page, "company" | "isUnclaimed"> & { words: string }) {
  const t = useExtracted();

  return (
    <div className="flex flex-col items-start gap-4">
      <p className="text-muted-foreground text-sm" role="status">
        {t({
          description:
            "Under the search field on a company's page, when none of its lessons is about what someone typed. The button under it sends their words to the company.",
          message: "No lesson on this yet.",
        })}
      </p>
      {company && <SendToCompany company={company} words={words} />}
      {isUnclaimed && <StartOnZoonk words={words} />}
    </div>
  );
}

export function CompanyLessons(page: Page) {
  const { company, courses, home, isUnclaimed = false, lessons, topics } = page;
  const language = useAppLocale();
  const [typed, setTyped] = useState("");
  const words = useDeferredValue(typed).trim();
  const [isSearching, setIsSearching] = useState(false);

  const said = useLessonWords({ brandSlug: company?.slug ?? null, isWanted: isSearching });

  const entries = useMemo(
    () => toFinderEntries({ courses, lessons, words: said.words }),
    [courses, lessons, said.words],
  );

  const index = useMemo(() => indexCourses({ courses: entries, topics }), [entries, topics]);
  const listed = entries.filter((entry) => entry.kind === "zoonk" || entry.lesson === null);
  const named = listCourseTopics({ courses: listed, topics });
  const topicId = useOpenTopic(named);
  // Lessons inside a course aren't on the page to be read through, so it takes more of them.
  const isLong = listed.length >= COURSES_WITH_TOPICS || entries.length >= LESSONS_WITH_FINDER;

  const found = words
    ? findCourses({ index, language, words }).map(({ course, line }) => toFound(course, line))
    : listed
        .filter((entry) => topicId !== null && entry.topicId === topicId)
        .map((entry) => toFound(entry));

  const { onKeyDown, results } = useFoundKeys();

  return (
    <div className="flex min-w-0 flex-col gap-10 lg:gap-12">
      <div className="flex min-w-0 flex-col gap-6">
        {isLong && (
          <div className="flex min-w-0 flex-col gap-3 lg:flex-row lg:items-center lg:gap-4">
            <FinderField
              onFocus={() => setIsSearching(true)}
              onKeyDown={onKeyDown}
              onType={setTyped}
              value={typed}
            />
            {named.length > 0 && (
              <CourseTopics
                className="max-lg:[--scroll-inset:var(--page-gutter)]"
                current={words ? null : topicId}
                home={home}
                onPick={() => setTyped("")}
                topics={named}
              />
            )}
          </div>
        )}
        {found.length > 0 && (
          <div onKeyDown={onKeyDown} ref={results} role="presentation">
            <Found {...page} found={found} />
          </div>
        )}
        {words && found.length === 0 && said.isRead && (
          <NothingFound company={company} isUnclaimed={isUnclaimed} words={words} />
        )}
        {found.length === 0 && (
          <div className="flex min-w-0 flex-col gap-10 lg:gap-12">
            {entries.length > 0 ? <LessonList {...page} /> : <NothingYet {...page} />}
          </div>
        )}
      </div>
      {company && !isLong && (
        <TitleColumn>
          <AskCompany company={company} />
        </TitleColumn>
      )}
      {!words && isUnclaimed && (
        <TitleColumn>
          <StartOnZoonk />
        </TitleColumn>
      )}
    </div>
  );
}
