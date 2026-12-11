"use client";

import { GoalForm, findGoalField } from "@/components/public/goal-form";
import { Link } from "@/i18n/navigation";
import { AudienceName } from "@zoonk/learn/_components/audience-mark";
import { FactSegments } from "@zoonk/learn/_components/task-meta";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Input } from "@zoonk/ui/components/input";
import { getSentenceSpace } from "@zoonk/utils/locale";
import { normalizeString } from "@zoonk/utils/string";
import { ChevronDownIcon, ChevronUpIcon, SearchIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type ReactNode, useDeferredValue, useId, useState } from "react";
import { type CourseCardData } from "./catalog-courses";
import { CatalogMark } from "./catalog-mark";

/** A laptop shows six rows of three at a time, a phone nine cards. */
const LAPTOP_PAGE = 18;
const PHONE_PAGE = 9;

/** Shorter words match too many descriptions to help, as in the catalog's search. */
const MIN_LINE_QUERY_LENGTH = 5;

const NO_MATCH_FORM_ID = "catalog-no-match-goal";

/** Titles first, then, for a longer query, courses whose line has the words. */
function matchCourses(courses: readonly CourseCardData[], query: string): CourseCardData[] {
  const words = normalizeString(query);

  if (!words) {
    return [...courses];
  }

  const titles = courses.filter((course) => course.match.title.includes(words));

  if (words.length < MIN_LINE_QUERY_LENGTH) {
    return titles;
  }

  const lines = courses.filter(
    (course) => !course.match.title.includes(words) && course.match.line.includes(words),
  );

  return [...titles, ...lines];
}

function CourseCard({
  course,
  hidden,
  showSubject,
}: {
  course: CourseCardData;
  hidden: "all" | "phone" | null;
  showSubject: boolean;
}) {
  return (
    <li className="st-card" data-hidden={hidden ?? undefined}>
      <Link className="st-card-link" href={course.href}>
        <span className="st-card-head">
          <CatalogMark course={course} />
          <span className="st-card-title">{course.title}</span>
        </span>
      </Link>

      {course.line && <p className="st-card-line">{course.line}</p>}

      <p className="st-card-meta">
        <span>
          <FactSegments
            facts={[
              course.audience && {
                content: <AudienceName audience={course.audience} />,
                key: "audience",
              },
              showSubject && course.subjectName,
            ]}
          />
        </span>
        {course.sizeLine && <span className="st-card-size">{course.sizeLine}</span>}
      </p>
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

/** "Show more courses" with how many show, then the way to a plan for anything. */
function ListEnd({
  laptopCount,
  onFocusGoal,
  onMore,
  phoneCount,
  total,
}: {
  laptopCount: number;
  onFocusGoal: () => void;
  onMore: () => void;
  phoneCount: number;
  total: number;
}) {
  const t = useExtracted();
  const space = getSentenceSpace(useAppLocale());

  return (
    <>
      <div className="st-listend">
        {phoneCount < total ? (
          <button
            className="st-listmore"
            data-laptop-done={laptopCount === total || undefined}
            onClick={onMore}
            type="button"
          >
            {t("Show more courses")}
            <ChevronDownIcon aria-hidden="true" />
          </button>
        ) : (
          <span />
        )}

        <span className="st-listcount">
          <span className="st-only-laptop">
            {t("{shown, number} of {total, number}", { shown: laptopCount, total })}
          </span>
          <span className="st-only-phone">
            {t("{shown, number} of {total, number}", { shown: phoneCount, total })}
          </span>
        </span>
      </div>

      <p className="st-anyline">
        {t("Not on the list?")}
        {space}
        <button className="st-anyline-go" onClick={onFocusGoal} type="button">
          {t("Build a plan for anything")}
          <ChevronUpIcon aria-hidden="true" />
        </button>
      </p>
    </>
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
      <h3 className="st-nomatch-title st-trim">
        {t({
          description:
            "Shown when no course in the catalog matches what the visitor typed in its search. {query} is what they typed.",
          message: "No course for “{query}” yet.",
          values: { query },
        })}
      </h3>
      <p className="st-lead st-nomatch-lead st-trim">
        {t("We don't need one. Say it as a goal, and we build your plan and its lessons for you.")}
      </p>
      <div className="st-nomatch-bar">
        <GoalForm action={goalAction} example={example} id={NO_MATCH_FORM_ID} />
      </div>
    </div>
  );
}

/**
 * The catalog's courses, three to a row with a hairline between rows. Every course is in the page
 * as a plain link; "Show more courses" only shows the next rows, so the page keeps an end and the
 * footer stays reachable. Search filters the list as it's typed, with the catalog search's rules.
 */
export function CatalogList({
  courses,
  example,
  goalAction,
  goalFormId,
  heading,
  rail,
  showSubject,
}: {
  courses: readonly CourseCardData[];
  example: string;
  goalAction: string;
  /** The page's goal box, which "Build a plan for anything" moves to. */
  goalFormId: string;
  /** The section's heading, beside the search field. */
  heading: ReactNode;
  /** The subjects, beside the list. */
  rail: ReactNode;
  showSubject: boolean;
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

  const focusGoal = () => {
    const field = findGoalField(goalFormId);
    const still = globalThis.matchMedia("(prefers-reduced-motion: reduce)").matches;
    field?.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "center" });
    field?.focus({ preventScroll: true });
  };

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

      <div className="st-cat">
        {rail}
        <div className="st-list">
          {searching && shown.length === 0 ? (
            <NoMatch example={example} goalAction={goalAction} query={deferredQuery.trim()} />
          ) : (
            <>
              <ul aria-label={t("Courses")} className="st-cards">
                {shown.map((course, index) => (
                  <CourseCard
                    course={course}
                    hidden={getHidden({ index, laptopCount, phoneCount })}
                    key={course.id}
                    showSubject={showSubject}
                  />
                ))}
              </ul>

              <ListEnd
                laptopCount={laptopCount}
                onFocusGoal={focusGoal}
                onMore={() => setPages((page) => page + 1)}
                phoneCount={phoneCount}
                total={shown.length}
              />
            </>
          )}
        </div>
      </div>
    </>
  );
}
