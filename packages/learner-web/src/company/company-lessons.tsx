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
import { CardGrid } from "./card-grid";
import { CourseCard } from "./course-card";
import { CourseTopics } from "./course-topics";
import { COURSES_WITH_TOPICS, findCourses, indexCourses, listCourseTopics } from "./find-courses";
import { FinderField } from "./finder-field";
import { BesideLessonCard, LeadLessonCard, LessonCard } from "./lesson-card";
import { ProductPictures } from "./product-pictures";
import { NoLessons } from "./profile-empties";
import { StartOnZoonk } from "./start-on-zoonk";

type Page = {
  color: string | null;
  /** Who what's asked goes to, or null for a company that isn't here to read it. */
  company: { name: string; slug: string } | null;
  /** Zoonk's own courses about its products. */
  courses: readonly BrandCourse[];
  /** Where the app keeps the company's pages: `/b/acme`, or nothing on its own site. */
  home: string;
  /** Nobody claimed the page, so what's asked becomes a plan on Zoonk. */
  isUnclaimed?: boolean;
  lessons: readonly CompanyCourse[];
  products: readonly BrandProductSummary[];
  topics: readonly BrandTopic[];
  /** Its own website, such as `acme.com`, where someone goes when it teaches nothing yet. */
  website: string | null;
};

type Entry = { about: string[]; id: string; title: string; topicId: string | null } & (
  | { course: BrandCourse; lesson: null }
  | { course: null; lesson: CompanyCourse }
);

function toEntries({ courses, lessons }: Pick<Page, "courses" | "lessons">): Entry[] {
  return [
    ...lessons.map((lesson) => ({
      about: [lesson.product.name, ...lesson.lessons.map(({ title }) => title)],
      course: null,
      id: lesson.id,
      lesson,
      title: lesson.title,
      topicId: lesson.topicId,
    })),
    ...courses.map((course) => ({
      about: [course.product.name, course.line],
      course,
      id: course.id,
      lesson: null,
      title: course.title,
      topicId: course.topicId,
    })),
  ];
}

function useOpenTopic(topics: readonly { id: string; slug: string }[]): string | null {
  const { topic } = useParams<{ topic?: string }>();

  // The browser's own address has the slug encoded, and the server's can have it as written.
  const open = topics.find(({ slug }) => [slug, encodeURIComponent(slug)].includes(topic ?? ""));

  return open?.id ?? null;
}

/** On a computer, as many as the lead's height holds. */
const MOST_BESIDE = 3;

/** The first lesson large, the next few beside it on a computer, then the rest in full rows. */
function LeadingLessons({ home, lessons }: { home: string; lessons: readonly CompanyCourse[] }) {
  const [lead, ...others] = lessons;
  const beside = others.slice(0, MOST_BESIDE);

  if (!lead) {
    return null;
  }

  return (
    <div className="flex flex-col gap-8 lg:gap-10">
      <div className="lead-lessons grid gap-8">
        <LeadLessonCard course={lead} home={home} isAlone={beside.length === 0} isMain />
        {beside.length > 0 && (
          <ul className="grid content-start gap-5 sm:grid-cols-2 sm:gap-6">
            {beside.map((course) => (
              <li key={course.id}>
                <BesideLessonCard count={beside.length} course={course} home={home} />
              </li>
            ))}
          </ul>
        )}
      </div>
      <LessonGrid home={home} lessons={others.slice(MOST_BESIDE)} />
    </div>
  );
}

function LessonGrid({ home, lessons }: { home: string; lessons: readonly CompanyCourse[] }) {
  return (
    lessons.length > 0 && (
      <CardGrid cards={lessons}>
        {(course, inRow) => <LessonCard course={course} home={home} inRow={inRow} />}
      </CardGrid>
    )
  );
}

/** One product's lessons: why it's worth it, then how to use it. The page's first is large. */
function ProductPart({
  home,
  isFirst,
  lessons,
  name,
}: {
  home: string;
  isFirst: boolean;
  lessons: readonly CompanyCourse[];
  /** Over its lessons, when the page has another product's too. */
  name: string | null;
}) {
  const t = useExtracted();
  const whys = lessons.filter(({ kind }) => kind === "why");
  const howTos = lessons.filter(({ kind }) => kind === "howTo");
  const Title = name ? "h3" : "h2";
  const Whys = isFirst ? LeadingLessons : LessonGrid;
  const HowTos = isFirst && whys.length === 0 ? LeadingLessons : LessonGrid;

  return (
    <section
      aria-label={name ?? undefined}
      className={cn("flex flex-col", whys.length > 0 ? "gap-8 lg:gap-12" : "gap-4 lg:gap-5")}
    >
      <div className="flex flex-col gap-4 empty:hidden lg:gap-5">
        {name && <h2 className="text-section lg:text-2xl lg:leading-8">{name}</h2>}
        <Whys home={home} lessons={whys} />
      </div>
      {howTos.length > 0 && (
        <div className="flex flex-col gap-4 lg:gap-5">
          <Title className="text-section">
            {t({
              description:
                "Over the lessons on a company's page that each teach one task with its product. It stands alone as a heading, over whole titles such as “Send an invoice”, so in Portuguese it’s “Como fazer”, never “Como”.",
              message: "How to",
            })}
          </Title>
          <HowTos home={home} lessons={howTos} />
        </div>
      )}
    </section>
  );
}

function ZoonkCourses({
  color,
  courses,
  home,
  isAlone,
}: Pick<Page, "color" | "courses" | "home"> & { isAlone: boolean }) {
  const t = useExtracted();

  return (
    <section className="flex flex-col gap-4 lg:gap-5">
      {!isAlone && (
        <h2 className="text-section">
          {t({
            description:
              "On a company's page, over the courses Zoonk made about its products. “Zoonk” is our name.",
            message: "Courses by Zoonk",
          })}
        </h2>
      )}
      <CardGrid cards={courses}>
        {(course) => <CourseCard color={color} course={course} home={home} />}
      </CardGrid>
    </section>
  );
}

/** Everything the page teaches, in its own order. */
function Everything({ color, courses, home, lessons }: Page) {
  const parts = [...Map.groupBy(lessons, ({ product }) => product.id).values()];

  return (
    <>
      {parts.map((part, index) => (
        <ProductPart
          home={home}
          isFirst={index === 0}
          key={part[0]?.product.id}
          lessons={part}
          name={parts.length > 1 ? (part[0]?.product.name ?? null) : null}
        />
      ))}
      {courses.length > 0 && (
        <ZoonkCourses color={color} courses={courses} home={home} isAlone={lessons.length === 0} />
      )}
    </>
  );
}

/** It teaches nothing yet: what it makes, then its website. */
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

/** What's about the words someone typed, or on the topic they opened. */
function Found({
  color,
  entries,
  home,
}: Pick<Page, "color" | "home"> & { entries: readonly Entry[] }) {
  const productCount = new Set(entries.map(({ course, lesson }) => (lesson ?? course)?.product.id))
    .size;

  return (
    <CardGrid cards={entries}>
      {({ course, lesson }, inRow) => (
        <>
          {lesson && (
            <LessonCard
              course={lesson}
              group={productCount > 1 ? lesson.product.name : undefined}
              home={home}
              inRow={inRow}
            />
          )}
          {course && <CourseCard color={color} course={course} home={home} />}
        </>
      )}
    </CardGrid>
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

/**
 * What a company's page teaches: its lessons, or what it makes while there are none. One with many
 * gets a field and a row of topics, and what nobody finds goes to the company.
 */
export function CompanyLessons(page: Page) {
  const { company, courses, home, isUnclaimed = false, lessons, topics } = page;
  const language = useAppLocale();
  const [typed, setTyped] = useState("");
  const words = useDeferredValue(typed).trim();

  const entries = useMemo(() => toEntries({ courses, lessons }), [courses, lessons]);
  const index = useMemo(() => indexCourses({ courses: entries, topics }), [entries, topics]);
  const named = listCourseTopics({ courses: entries, topics });
  const topicId = useOpenTopic(named);
  const isLong = entries.length >= COURSES_WITH_TOPICS;

  const found = words
    ? findCourses({ index, language, words })
    : entries.filter((entry) => topicId !== null && entry.topicId === topicId);

  return (
    <div className="flex min-w-0 flex-col gap-10 lg:gap-12">
      <div className="flex min-w-0 flex-col gap-6">
        {isLong && (
          <div className="flex min-w-0 flex-col gap-3 lg:flex-row lg:items-center lg:gap-4">
            <FinderField onType={setTyped} value={typed} />
            {named.length > 0 && (
              <CourseTopics
                className="page-topics"
                current={words ? null : topicId}
                home={home}
                onPick={() => setTyped("")}
                topics={named}
              />
            )}
          </div>
        )}
        {found.length > 0 && <Found {...page} entries={found} />}
        {words && found.length === 0 && (
          <NothingFound company={company} isUnclaimed={isUnclaimed} words={words} />
        )}
        {!words && topicId === null && (
          <div className="flex min-w-0 flex-col gap-10 lg:gap-12">
            {entries.length > 0 ? <Everything {...page} /> : <NothingYet {...page} />}
          </div>
        )}
      </div>
      {!words && company && <AskCompany company={company} />}
      {!words && isUnclaimed && <StartOnZoonk />}
    </div>
  );
}
