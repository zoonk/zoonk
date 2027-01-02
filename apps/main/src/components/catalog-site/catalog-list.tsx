"use client";

import { GoalForm } from "@/components/public/goal-form";
import { AudienceName } from "@zoonk/learn/_components/audience-mark";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { Input } from "@zoonk/ui/components/input";
import { Headline } from "@zoonk/ui/components/poster-field";
import { normalizeForSearch } from "@zoonk/utils/string";
import { SearchIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type ReactNode, useDeferredValue, useId, useState } from "react";
import { type CourseCardData } from "./catalog-courses";
import { CourseArt } from "./course-art";
import { getCourseTone } from "./course-tone";

/** A laptop shows three rows of four at a time, a phone four rows of two. */
const LAPTOP_PAGE = 12;
const PHONE_PAGE = 8;

/** A longer name is set smaller, so its picture still shows whole under it. */
const LONG_NAME = 24;

/** Shorter words match too many descriptions to help, as in the catalog's search. */
const MIN_LINE_QUERY_LENGTH = 5;

const NO_MATCH_FORM_ID = "catalog-no-match-goal";

/** A title listed under the course isn't on its card, so it matches only where a word starts. */
function matchesTitle({ match }: CourseCardData, words: string): boolean {
  return (
    match.title.includes(words) ||
    match.listedTitles.some((title) => ` ${title}`.includes(` ${words}`))
  );
}

/** Titles first, then, for a longer query, courses whose line has the words. */
function matchCourses(courses: readonly CourseCardData[], query: string): CourseCardData[] {
  const words = normalizeForSearch(query);

  if (!words) {
    return [...courses];
  }

  const titles = courses.filter((course) => matchesTitle(course, words));

  if (words.length < MIN_LINE_QUERY_LENGTH) {
    return titles;
  }

  const lines = courses.filter(
    (course) => !matchesTitle(course, words) && course.match.line.includes(words),
  );

  return [...titles, ...lines];
}

function CoursePoster({
  course,
  hidden,
}: {
  course: CourseCardData;
  hidden: "all" | "phone" | null;
}) {
  return (
    <li data-hidden={hidden ?? undefined}>
      <Link className="st-poster st-cposter" data-tone={getCourseTone(course)} href={course.href}>
        <div className="st-poster-words">
          <Headline as="p" data-long={course.title.length > LONG_NAME || undefined} size="goal">
            {course.title}
          </Headline>
          {course.audience && (
            <span className="st-poster-note">
              <AudienceName audience={course.audience} />
            </span>
          )}
        </div>
        <CourseArt
          course={course}
          instrumentArt={course.instrumentArt}
          sizes="(width < 64rem) 50vw, 290px"
          subject={course.subject}
        />
      </Link>
    </li>
  );
}

/** Past the laptop's rows a card waits everywhere; past the phone's, only on a phone. */
function getHidden({
  index,
  laptopCount,
  phoneCount,
}: {
  index: number;
  laptopCount: number;
  phoneCount: number;
}): "all" | "phone" | null {
  if (index >= laptopCount) {
    return "all";
  }

  return index >= phoneCount ? "phone" : null;
}

/** "Show more courses" with how many show. */
function ListEnd({
  laptopCount,
  onMore,
  phoneCount,
  total,
}: {
  laptopCount: number;
  onMore: () => void;
  phoneCount: number;
  total: number;
}) {
  const t = useExtracted();

  return (
    <div className="st-listend">
      {phoneCount < total && (
        <button
          className="st-button st-button-ghost"
          data-laptop-done={laptopCount === total || undefined}
          onClick={onMore}
          type="button"
        >
          {t("Show more courses")}
        </button>
      )}

      <span className="st-note" hidden={total <= PHONE_PAGE}>
        <span className="st-only-laptop">
          {t("{shown, number} of {total, number}", { shown: laptopCount, total })}
        </span>
        <span className="st-only-phone">
          {t("{shown, number} of {total, number}", { shown: phoneCount, total })}
        </span>
      </span>
    </div>
  );
}

/** Nothing matches: the goal box answers, since a plan doesn't need a course. */
function NoMatch({
  example,
  goalAction,
  query,
}: {
  example: string;
  goalAction: string;
  query: string;
}) {
  const t = useExtracted();

  return (
    <div className="st-nomatch" role="status">
      <h3 className="st-nomatch-title">
        {t({
          description:
            "Shown when no course in the catalog matches what the visitor typed in its search. {query} is what they typed.",
          message: "No course for “{query}” yet.",
          values: { query },
        })}
      </h3>
      <p className="st-lead">
        {t("We don’t need one. Say it as a goal, and we build your plan and its lessons for you.")}
      </p>
      <div className="st-nomatch-bar">
        <GoalForm action={goalAction} example={example} id={NO_MATCH_FORM_ID} />
      </div>
    </div>
  );
}

/**
 * The catalog's courses as a grid of posters. Every course is in the page as a plain link; "Show
 * more courses" only shows the next rows, so the page keeps an end and the footer stays reachable.
 * Search filters the list as it's typed, with the catalog search's rules.
 */
export function CatalogList({
  courses,
  empty,
  example,
  filter,
  goalAction,
  heading,
}: {
  courses: readonly CourseCardData[];
  /** In place of the list, for a subject with no course yet. */
  empty: ReactNode;
  example: string;
  /** The subjects, over the list. */
  filter: ReactNode;
  goalAction: string;
  /** The section's heading, beside the search field. */
  heading: ReactNode;
}) {
  const t = useExtracted();
  const searchId = useId();
  const [query, setQuery] = useState("");
  const [pages, setPages] = useState(1);
  const deferredQuery = useDeferredValue(query);
  const searching = deferredQuery.trim().length > 0;
  const shown = searching ? matchCourses(courses, deferredQuery) : courses;
  const laptopCount = searching ? shown.length : Math.min(shown.length, pages * LAPTOP_PAGE);
  const phoneCount = searching ? shown.length : Math.min(shown.length, pages * PHONE_PAGE);

  if (courses.length === 0) {
    return (
      <>
        <div className="st-cathead">{heading}</div>
        {filter}
        {empty}
      </>
    );
  }

  return (
    <>
      <div className="st-cathead">
        {heading}
        <div className="st-find">
          <SearchIcon aria-hidden="true" className="st-find-icon" />
          <label className="sr-only" htmlFor={searchId}>
            {t("Search courses")}
          </label>
          <Input
            autoComplete="off"
            className="st-find-input"
            id={searchId}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("Search courses")}
            type="search"
            value={query}
          />
        </div>
      </div>

      {filter}

      {searching && shown.length === 0 ? (
        <NoMatch example={example} goalAction={goalAction} query={deferredQuery.trim()} />
      ) : (
        <>
          <ul aria-label={t("Courses")} className="st-courses">
            {shown.map((course, index) => (
              <CoursePoster
                course={course}
                hidden={getHidden({ index, laptopCount, phoneCount })}
                key={course.id}
              />
            ))}
          </ul>

          <ListEnd
            laptopCount={laptopCount}
            onMore={() => setPages((page) => page + 1)}
            phoneCount={phoneCount}
            total={shown.length}
          />
        </>
      )}
    </>
  );
}
