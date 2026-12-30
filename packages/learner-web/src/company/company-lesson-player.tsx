"use client";

import { type LessonCover } from "@zoonk/core/brands/lessons/company-course";
import { type NextCompanyLesson } from "@zoonk/core/brands/lessons/contract";
import { type PlayableLibraryLesson } from "@zoonk/core/lesson-player/playable-lesson";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import {
  TASK_WRAPPING_ACTION_CLASS,
  TaskActionBar,
  TaskActionLabel,
  TaskActions,
  TaskBody,
} from "@zoonk/learn/_components/task-layout";
import { LearnLink } from "@zoonk/learn/learn-link";
import { UntrackedLearnProvider } from "@zoonk/learn/learn-provider";
import { goBackOnClick } from "@zoonk/learn/shell/app-history";
import { UpcomingProductPicture } from "@zoonk/player/lesson/_components/product-picture";
import {
  type LessonPlayerSlots,
  useLessonPlayer,
} from "@zoonk/player/lesson/lesson-player-context";
import { LessonPlayerProvider } from "@zoonk/player/lesson/lesson-player-provider";
import { LessonPlayerShell } from "@zoonk/player/lesson/lesson-player-shell";
import { PREVIEW_LEARNER_ID, localAdapters } from "@zoonk/player/preview/preview-lesson";
import { VisitChoicesProvider } from "@zoonk/player/preview/visit-choices";
import { buttonVariants } from "@zoonk/ui/components/button";
import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useRouter } from "next/navigation";
import { Activity, useEffect, useEffectEvent, useMemo } from "react";
import { LearnerProvider } from "../components/learn/learner-provider";
import { Link } from "../i18n/navigation";
import { useLearnerSummary } from "../lib/learner/use-learner-summary";
import { keepFinishedLesson } from "./finished-lessons";
import { getLessonHref } from "./lesson-href";
import { createLessonVisit } from "./lesson-visit";

type CompanyLessonPlayerProps = {
  company: { name: string; slug: string };
  /** The page is live, so what happens in the lesson counts for the company. */
  counts: boolean;
  /** Where the app keeps the company's pages: `/b/acme`, or nothing on its own site. */
  home: string;
  lesson: PlayableLibraryLesson;
  next: NextCompanyLesson | null;
  nextCover: LessonCover | null;
};

type Visit = ReturnType<typeof createLessonVisit>;

/** Back to the page as they left it, instead of opening it again from its top. */
function ReturnLink({ onClick, ...props }: React.ComponentProps<typeof LearnLink>) {
  return (
    <LearnLink
      {...props}
      onClick={(event) => {
        onClick?.(event);
        goBackOnClick(event);
      }}
    />
  );
}

/** The next lesson takes this one's place in the history, so ✕ and Back lead to the page from any of them. */
function NextLink({
  company,
  home,
  next,
}: Pick<CompanyLessonPlayerProps, "company" | "home" | "next">) {
  const t = useExtracted();

  const look = {
    className: cn(
      buttonVariants({ size: "xl", variant: "outline" }),
      TASK_WRAPPING_ACTION_CLASS,
      "h-auto whitespace-normal max-lg:px-4",
    ),
    "data-slot": "question-second-action",
  };

  return next ? (
    <Link {...look} href={getLessonHref({ ...next, home })} prefetch replace>
      <TaskActionLabel>
        {t({
          description:
            "The second button at the end of a company's lesson, which opens the one after it. {title} is that lesson's title.",
          message: "Next: {title}",
          values: { title: next.title },
        })}
      </TaskActionLabel>
    </Link>
  ) : (
    <ReturnLink {...look} href={home || "/"}>
      <TaskActionLabel>
        {t({
          description:
            "The second button at the end of a company's last lesson, which goes back to its page. {company} is its name.",
          message: "More from {company}",
          values: { company: company.name },
        })}
      </TaskActionLabel>
    </ReturnLink>
  );
}

/** Follows someone through the lesson: what it counts for the company, and the check their device keeps. */
function FollowVisit({
  lesson: { id, steps },
  nextCover,
  visit,
}: Pick<CompanyLessonPlayerProps, "lesson" | "nextCover"> & { visit: Visit | null }) {
  const { screen, state } = useLessonPlayer();
  const { engaged } = state;
  const stepId = screen.step?.id;
  const isLast = state.phase === "completed" || stepId === steps.at(-1)?.id;
  const isSignedIn = useLearnerSummary().status === "ready";

  useEffect(() => {
    if (engaged && isSignedIn) {
      // Without it the finish still counts, naming nobody.
      visit?.knowPerson().catch(() => null);
    }
  }, [engaged, isSignedIn, visit]);

  useEffect(() => {
    if (stepId) {
      visit?.reach(stepId);
    }

    if (engaged) {
      visit?.open();
    }

    if (engaged && isLast) {
      keepFinishedLesson(id);
      visit?.finish();
    }
  }, [engaged, id, isLast, stepId, visit]);

  const leave = useEffectEvent(() => visit?.leave());

  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") {
        leave();
      }
    };

    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", leave);

    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", leave);
      leave();
    };
  }, []);

  return (
    isLast &&
    nextCover && (
      <Activity mode="hidden">
        <UpcomingProductPicture
          frame={nextCover.frame ?? undefined}
          image={{ ...nextCover, alt: "", id: nextCover.url }}
        />
      </Activity>
    )
  );
}

/** The end of a lesson whose last screen has no button into the product. */
function LessonEnd({ children, title }: { children: React.ReactNode; title: string }) {
  return (
    <>
      <TaskBody>
        <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
          <DoneMark className="size-12" />
          <p className="text-title text-balance">{title}</p>
        </div>
      </TaskBody>
      <TaskActionBar>
        <TaskActions>{children}</TaskActions>
      </TaskActionBar>
    </>
  );
}

function usePageSlots({
  company,
  home,
  lesson: { title },
  next,
  visit,
}: Pick<CompanyLessonPlayerProps, "company" | "home" | "lesson" | "next"> & {
  visit: Visit | null;
}): LessonPlayerSlots {
  const productNext = <NextLink company={company} home={home} next={next} />;

  return {
    completion: () => <LessonEnd title={title}>{productNext}</LessonEnd>,
    completionKeepsHeader: true,
    onProductOpen: visit?.goOn,
    productNext,
  };
}

function LessonVisit(props: CompanyLessonPlayerProps) {
  const { company, counts, home, lesson, nextCover } = props;
  const pageHref = home || "/";

  const visit = useFirstValue(() =>
    counts ? createLessonVisit({ brandSlug: company.slug, lessonId: lesson.id }) : null,
  );

  const adapters = useMemo(() => localAdapters(lesson), [lesson]);

  return (
    <LessonPlayerProvider
      adapters={adapters}
      isPageLesson
      lesson={lesson}
      linkComponent={ReturnLink}
      routes={{
        exit: pageHref,
        exitTo: null,
        mistakes: pageHref,
        nextLesson: null,
        seePlan: () => pageHref,
        signUp: pageHref,
      }}
      slots={usePageSlots({ ...props, visit })}
      viewer={{ learnerId: PREVIEW_LEARNER_ID }}
    >
      <LessonPlayerShell />
      <FollowVisit lesson={lesson} nextCover={nextCover} visit={visit} />
    </LessonPlayerProvider>
  );
}

/**
 * A lesson on a company's page, for anyone: it plays on their device alone, so there's no account,
 * plan, model or saved answer. Opened again, it starts over; Back and forward keep the screen.
 */
export function CompanyLessonPlayer(props: CompanyLessonPlayerProps) {
  const { bfcacheId } = useRouter();

  return (
    <LearnerProvider>
      <UntrackedLearnProvider>
        <VisitChoicesProvider>
          <LessonVisit key={bfcacheId} {...props} />
        </VisitChoicesProvider>
      </UntrackedLearnProvider>
    </LearnerProvider>
  );
}
