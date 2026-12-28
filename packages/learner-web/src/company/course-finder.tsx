"use client";

import { type BrandCourse, type BrandTopic } from "@zoonk/core/brands/directory/contract";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import {
  OnDemandGoalErrorAlert,
  loadGoalError,
} from "@zoonk/learn/onboarding/entry/on-demand-goal-error";
import { type GoalError, useStartError } from "@zoonk/learn/onboarding/goal-errors";
import { OnDemandToolNotices } from "@zoonk/learn/tools/on-demand-attachments";
import { type ToolBoxState, useToolBox } from "@zoonk/learn/tools/use-tool-box";
import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { COURSE_GRID_CLASS } from "@zoonk/ui/patterns/company-page/company-page";
import { BookOpenIcon, SearchIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useParams } from "next/navigation";
import { useDeferredValue, useMemo, useState } from "react";
import { useSignUpHref } from "../components/learn/use-sign-up-href";
import { GUEST_ATTACH_ACTIONS } from "../lib/goals/guest-attach-actions";
import { useSendGoal } from "../lib/goals/use-send-goal";
import { ProfileEmpty } from "../profile/profile-empty";
import { CourseCard, getCourseHref } from "./course-card";
import { CourseTopics } from "./course-topics";
import {
  START_TOPIC,
  findCourses,
  indexCourses,
  listCourseTopics,
  listTopicCourses,
  numberSteps,
} from "./find-courses";
import { FinderField } from "./finder-field";
import { useProblemBox } from "./use-problem-box";

type Page = {
  color: string | null;
  courses: readonly BrandCourse[];
  /** Where the app keeps the company's pages: `/b/acme`, or nothing on its own site. */
  home: string;
  /** Inside the app a phone keeps the field behind its icon, since the page's tabs come first. */
  isFieldFolded?: boolean;
  topics: readonly BrandTopic[];
};

type Asking = { box: ToolBoxState; error: GoalError | null };

function useOpenTopic(topics: readonly { id: string; slug: string }[]): string | null {
  const { topic } = useParams<{ topic?: string }>();

  // The browser's own address has the slug encoded, and the server's can have it as written.
  const open = topics.find(({ slug }) => [slug, encodeURIComponent(slug)].includes(topic ?? ""));

  return open?.id ?? null;
}

function CourseGrid({
  color,
  courses,
  home,
  isSteps,
  topicNames,
}: Pick<Page, "color" | "courses" | "home"> & {
  /** They're taken in order, one product after another. */
  isSteps: boolean;
  /** Said on each card, unless the open topic already does. */
  topicNames: ReadonlyMap<string, string>;
}) {
  const steps = isSteps ? numberSteps(courses) : null;
  const productCount = new Set(courses.map(({ product }) => product.id)).size;

  const getGroup = ({ product, topicId }: BrandCourse) =>
    isSteps && productCount > 1 ? product.name : topicNames.get(topicId ?? "");

  return (
    <ul className={COURSE_GRID_CLASS}>
      {courses.map((course, index) => (
        <li key={course.id}>
          <CourseCard
            color={color}
            course={course}
            group={getGroup(course)}
            href={getCourseHref({ course, home })}
            isMain={index === 0}
            step={steps?.get(course.id)}
          />
        </li>
      ))}
    </ul>
  );
}

/** None of them is about what was typed, or the company has none at all. */
function Nothing({ hasWords }: { hasWords: boolean }) {
  const t = useExtracted();

  return hasWords ? (
    <p className="text-muted-foreground text-sm" role="status">
      {t({
        description:
          "Under the field over a company's courses, when none of them is about what someone typed. The button beside the field makes a plan for it.",
        message: "No course on this yet.",
      })}
    </p>
  ) : (
    <ProfileEmpty
      icon={BookOpenIcon}
      title={t({
        description: "On the page of a company that has no courses yet.",
        message: "No courses yet",
      })}
    />
  );
}

function Finder({
  box,
  color,
  courses,
  error,
  home,
  isFieldFolded = false,
  topics,
}: Asking & Page) {
  const t = useExtracted();
  const language = useAppLocale();
  const signUpHref = useSignUpHref();
  const [typed, setTyped] = useState(box.defaultValue ?? "");
  const [isOpen, setIsOpen] = useState(!isFieldFolded);
  const words = useDeferredValue(typed).trim();

  const startName = t({
    description:
      "The first topic over a company's courses, for someone who just got its product: the courses that teach how to use it, in order.",
    message: "Start here",
  });

  const named = listCourseTopics({ courses, startName, topics });
  const topicId = useOpenTopic(named);
  const index = useMemo(() => indexCourses({ courses, topics }), [courses, topics]);

  const shown = words
    ? findCourses({ index, language, words })
    : listTopicCourses({ courses, topicId });

  const isAsking = typed.trim() !== "" || box.attached.length > 0;
  const isInTopic = !words && topicId !== null && topicId !== START_TOPIC;
  const hasTopics = named.length > 0;
  const isFolded = !isOpen && hasTopics;

  return (
    <section
      aria-label={t({ description: "Names a company's list of courses.", message: "Courses" })}
      className="flex min-w-0 flex-col gap-6"
    >
      <div className="flex flex-col gap-3">
        <div className="flex min-w-0 flex-col gap-3 lg:flex-row lg:items-start lg:gap-4">
          {/* Folded, it still takes focus, which opens it: a phone raises its keyboard only for a field focused by the tap itself. */}
          <div
            className={cn("min-w-0 lg:w-92 lg:shrink-0", isFolded && "max-lg:sr-only")}
            onFocus={() => {
              setIsOpen(true);
              loadGoalError();
            }}
          >
            <FinderField box={box} isAsking={isAsking} onType={setTyped} />
          </div>
          {hasTopics && (
            <div className={cn("flex min-w-0 gap-2", isAsking && "max-lg:hidden")}>
              {isFolded && (
                <Button
                  aria-label={t("Search")}
                  className="lg:hidden"
                  onClick={() => box.field.field.ref.current?.focus()}
                  size="icon"
                  variant="outline"
                >
                  <SearchIcon aria-hidden="true" />
                </Button>
              )}
              <CourseTopics
                className={cn(
                  "max-lg:-me-(--page-gutter) max-lg:**:data-[slot=horizontal-scroll-content]:pe-(--page-gutter)",
                  !isFolded &&
                    "max-lg:-ms-(--page-gutter) max-lg:**:data-[slot=horizontal-scroll-content]:ps-(--page-gutter)",
                )}
                current={words ? null : topicId}
                home={home}
                onPick={() => box.field.replace("")}
                topics={named}
              />
            </div>
          )}
        </div>
        <OnDemandToolNotices box={box} />
        <OnDemandGoalErrorAlert error={error} signUpHref={signUpHref} />
      </div>
      {shown.length > 0 ? (
        <CourseGrid
          color={color}
          courses={shown}
          home={home}
          isSteps={!words && topicId === START_TOPIC}
          topicNames={new Map(isInTopic ? [] : topics.map(({ id, name }) => [id, name]))}
        />
      ) : (
        <Nothing hasWords={words !== ""} />
      )}
    </section>
  );
}

function CompanyFinder({ companySlug, ...page }: Page & { companySlug: string }) {
  return <Finder {...page} {...useProblemBox({ companySlug })} />;
}

/** Nobody at the company answers here yet, so what's asked becomes a goal like any other. */
function GoalFinder(page: Page) {
  const send = useSendGoal();
  const startError = useStartError();
  const [error, setError] = useState<GoalError | null>(null);

  const box = useToolBox({
    attach: GUEST_ATTACH_ACTIONS,
    language: useAppLocale(),
    onFailed: () => setError(startError({ status: "failed" })),
    onSend: ({ sourceIds, words }) => {
      setError(null);
      send(words, sourceIds);
      return Promise.resolve();
    },
  });

  return <Finder {...page} box={box} error={error} />;
}

/**
 * Every course of a company: one field, one row of topics and one kind of card. `companySlug` names
 * the company that answers what's asked, and is left out where nobody claimed the page.
 */
export function CourseFinder({ companySlug, ...page }: Page & { companySlug?: string }) {
  return companySlug ? (
    <CompanyFinder {...page} companySlug={companySlug} />
  ) : (
    <GoalFinder {...page} />
  );
}
