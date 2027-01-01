"use client";

import { type PlayableLibraryLesson } from "@zoonk/core/lesson-player/playable-lesson";
import { type LearnAdapters, LearnProvider } from "@zoonk/learn/learn-provider";
import { COMPANY_SCREENS } from "@zoonk/player/lesson/company-screens";
import { LessonEmbedShell } from "@zoonk/player/lesson/embed/lesson-embed-shell";
import { LessonPlayerProvider } from "@zoonk/player/lesson/lesson-player-provider";
import { PREVIEW_LEARNER_ID, localAdapters } from "@zoonk/player/preview/preview-lesson";
import { VisitChoicesProvider } from "@zoonk/player/preview/visit-choices";
import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { useMemo, useState } from "react";
import { type LessonVisit, createLessonVisit } from "./lesson-visit";
import { useLessonVisit } from "./use-lesson-visit";

/** Nothing here leads to a page of ours. */
const NOWHERE = "";

function OutsideLink({
  children,
  className,
  href,
}: {
  children?: React.ReactNode;
  className?: string;
  href: string;
}) {
  return (
    <a className={className} href={href} rel="noreferrer" target="_blank">
      {children}
    </a>
  );
}

const ADAPTERS: LearnAdapters = {
  analytics: { track: () => null },
  linkComponent: OutsideLink,
  loadCountries: () => Promise.resolve(null),
  routes: { buddy: NOWHERE, learn: NOWHERE, practice: NOWHERE, signUp: NOWHERE, stages: NOWHERE },
};

const ROUTES = {
  exit: NOWHERE,
  exitTo: null,
  mistakes: NOWHERE,
  nextLesson: null,
  seePlan: () => NOWHERE,
  signUp: NOWHERE,
};

function FollowVisit({
  lesson: { steps },
  visit,
}: {
  lesson: PlayableLibraryLesson;
  visit: LessonVisit;
}) {
  useLessonVisit({ steps, visit });
  return null;
}

/**
 * A company's lesson inside someone else's page. It knows nobody and keeps nothing, and playing it
 * again is the same visit.
 */
export function EmbeddedLessonPlayer({
  brandSlug,
  lesson,
}: {
  brandSlug: string;
  lesson: PlayableLibraryLesson;
}) {
  const [round, setRound] = useState(0);

  const visit = useFirstValue(() =>
    createLessonVisit({ brandSlug, embedded: true, lessonId: lesson.id }),
  );

  const adapters = useMemo(() => localAdapters(lesson), [lesson]);

  return (
    <LearnProvider adapters={ADAPTERS}>
      <VisitChoicesProvider key={round}>
        <LessonPlayerProvider
          adapters={adapters}
          companyScreens={COMPANY_SCREENS}
          lesson={lesson}
          linkComponent={OutsideLink}
          routes={ROUTES}
          slots={{
            completion: () => null,
            onProductOpen: visit.goOn,
            onReplay: () => setRound((last) => last + 1),
          }}
          viewer={{ learnerId: PREVIEW_LEARNER_ID }}
        >
          <LessonEmbedShell />
          <FollowVisit lesson={lesson} visit={visit} />
        </LessonPlayerProvider>
      </VisitChoicesProvider>
    </LearnProvider>
  );
}
