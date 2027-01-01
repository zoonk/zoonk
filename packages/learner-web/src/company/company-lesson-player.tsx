"use client";

import { type CompanyCourse, type CoverPicture } from "@zoonk/core/brands/lessons/company-course";
import { type NextCompanyLesson } from "@zoonk/core/brands/lessons/contract";
import { isCourse } from "@zoonk/core/brands/lessons/course-lessons";
import { type LessonPlace } from "@zoonk/core/lesson-player/lesson-place-contract";
import { type PlayableLibraryLesson } from "@zoonk/core/lesson-player/playable-lesson";
import { UntrackedLearnProvider } from "@zoonk/learn/learn-provider";
import { ReturnLink } from "@zoonk/learn/shell/return-link";
import { UpcomingProductPicture } from "@zoonk/player/lesson/_components/product-picture";
import { COMPANY_SCREENS } from "@zoonk/player/lesson/company-screens";
import {
  type LessonPlayerSlots,
  useLessonPlayer,
} from "@zoonk/player/lesson/lesson-player-context";
import { LessonPlayerProvider } from "@zoonk/player/lesson/lesson-player-provider";
import { LessonPlayerShell } from "@zoonk/player/lesson/lesson-player-shell";
import { PREVIEW_LEARNER_ID, localAdapters } from "@zoonk/player/preview/preview-lesson";
import { VisitChoicesProvider } from "@zoonk/player/preview/visit-choices";
import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { useIsMounted } from "@zoonk/ui/hooks/use-is-mounted";
import { useRouter } from "next/navigation";
import { Activity, useEffect, useMemo, useRef } from "react";
import { LearnerProvider } from "../components/learn/learner-provider";
import { Link } from "../i18n/navigation";
import { useLearnerSummary } from "../lib/learner/use-learner-summary";
import { keepFinishedLesson } from "./finished-lessons";
import { forgetLeftLesson, keepLeftLesson, readLeftLesson } from "./left-lessons";
import { type LessonAction, LessonEnd, LessonNext } from "./lesson-end";
import { getCourseHref } from "./lesson-href";
import { type LessonVisit, createLessonVisit } from "./lesson-visit";
import { useLessonVisit } from "./use-lesson-visit";
import { WholeLesson } from "./whole-lesson";

type CompanyLessonPlayerProps = {
  company: { name: string; slug: string };
  /** The page is live, so what happens in the lesson counts for the company. */
  counts: boolean;
  course: CompanyCourse;
  home: string;
  lesson: PlayableLibraryLesson;
  next: NextCompanyLesson | null;
  nextPicture: CoverPicture | null;
};

/** In a course, what a lesson's last button opens waits on the screen after it, beside the next lesson. */
function takeLastAction(lesson: PlayableLibraryLesson): {
  action: LessonAction | null;
  lesson: PlayableLibraryLesson;
} {
  const last = lesson.steps.at(-1);

  if (last?.kind !== "explanation" || !last.content.action) {
    return { action: null, lesson };
  }

  const { action, ...content } = last.content;

  return {
    action,
    lesson: { ...lesson, steps: [...lesson.steps.slice(0, -1), { ...last, content }] },
  };
}

function FollowVisit({
  isResumed,
  lesson: { id, steps },
  nextPicture,
  visit,
}: Pick<CompanyLessonPlayerProps, "lesson" | "nextPicture"> & {
  isResumed: boolean;
  visit: LessonVisit | null;
}) {
  const { screen, state } = useLessonPlayer();
  const { engaged, localPlace } = state;
  const { status } = useLearnerSummary();
  const stepId = screen.step?.id;
  const isDone = useRef(false);

  // Before anything the visit says, so all of it goes with who they are.
  useEffect(() => {
    if ((engaged || isResumed) && status === "ready") {
      visit?.knowPerson();
    }
  }, [engaged, isResumed, status, visit]);

  const { isLast } = useLessonVisit({
    isBack: isResumed,
    isKnown: status !== "not-loaded",
    steps,
    visit,
  });

  useEffect(() => {
    if (engaged && isLast) {
      isDone.current = true;
      keepFinishedLesson(id);
      forgetLeftLesson(id);
    } else if (localPlace && stepId && !isDone.current) {
      keepLeftLesson(id, { ...localPlace, stepId });
    }
  }, [engaged, id, isLast, localPlace, stepId]);

  return (
    isLast &&
    nextPicture && (
      <Activity mode="hidden">
        <UpcomingProductPicture
          frame={nextPicture.frame ?? undefined}
          image={{ ...nextPicture, alt: "", id: nextPicture.url }}
        />
      </Activity>
    )
  );
}

/** The way to a lesson's course, which says what it takes, for whoever came to the lesson first. */
function CourseLink({ course, home }: { course: CompanyCourse; home: string }) {
  return (
    <Link
      className="decoration-foreground/25 hover:text-foreground focus-visible:ring-ring/50 rounded-xs underline underline-offset-4 outline-none focus-visible:ring-3"
      href={getCourseHref({ course, home })}
      lang={course.language}
    >
      {course.title}
    </Link>
  );
}

function toSlots({
  action,
  course,
  lesson,
  visit,
  ...place
}: Omit<React.ComponentProps<typeof LessonEnd>, "lessonId" | "title"> & {
  lesson: PlayableLibraryLesson;
}): LessonPlayerSlots {
  return {
    asideEnd: <WholeLesson hasName lesson={lesson} />,
    completion: () => (
      <LessonEnd
        {...place}
        action={action}
        course={course}
        lessonId={lesson.id}
        title={lesson.title}
        visit={visit}
      />
    ),
    completionKeepsHeader: true,
    headerEnd: <WholeLesson lesson={lesson} />,
    onProductOpen: visit?.goOn,
    partOf: isCourse(course) && <CourseLink course={course} home={place.home} />,
    productNext: <LessonNext {...place} />,
  };
}

function PlayedLesson({
  company,
  counts,
  course,
  home,
  lesson: written,
  next,
  nextPicture,
  place,
}: CompanyLessonPlayerProps & { place: LessonPlace | null }) {
  const inCourse = isCourse(course);
  const pageHref = inCourse ? getCourseHref({ course, home }) : home || "/";

  const { action, lesson } = useMemo(
    () => (inCourse ? takeLastAction(written) : { action: null, lesson: written }),
    [inCourse, written],
  );

  const visit = useFirstValue(() =>
    counts ? createLessonVisit({ brandSlug: company.slug, lessonId: lesson.id }) : null,
  );

  const adapters = useMemo(() => localAdapters(lesson), [lesson]);

  return (
    <LessonPlayerProvider
      adapters={adapters}
      companyScreens={COMPANY_SCREENS}
      lesson={lesson}
      linkComponent={ReturnLink}
      place={place ?? undefined}
      routes={{
        exit: pageHref,
        exitTo: null,
        mistakes: pageHref,
        nextLesson: null,
        seePlan: () => pageHref,
        signUp: pageHref,
      }}
      slots={toSlots({ action, company, course, home, lesson: written, next, visit })}
      viewer={{ learnerId: PREVIEW_LEARNER_ID }}
    >
      <LessonPlayerShell />
      <FollowVisit
        isResumed={place !== null}
        lesson={lesson}
        nextPicture={nextPicture}
        visit={visit}
      />
    </LessonPlayerProvider>
  );
}

/** Where this device left it, once the page is the device's: the server's HTML opens on the first screen. */
function LeftLesson(props: CompanyLessonPlayerProps) {
  const lessonId = props.lesson.id;
  const isMounted = useIsMounted();
  const place = useMemo(() => (isMounted ? readLeftLesson(lessonId) : null), [isMounted, lessonId]);

  return <PlayedLesson key={place?.stepId} {...props} place={place} />;
}

/**
 * A lesson on a company's page, for anyone: it plays on their device alone, so there's no account,
 * plan, model or saved answer. Left halfway, it opens where they were; finished, it starts over.
 */
export function CompanyLessonPlayer(props: CompanyLessonPlayerProps) {
  const { bfcacheId } = useRouter();

  return (
    <LearnerProvider>
      <UntrackedLearnProvider>
        <VisitChoicesProvider>
          <LeftLesson key={bfcacheId} {...props} />
        </VisitChoicesProvider>
      </UntrackedLearnProvider>
    </LearnerProvider>
  );
}
