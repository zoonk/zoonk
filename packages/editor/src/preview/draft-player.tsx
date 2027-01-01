"use client";

import {
  type DraftPicture,
  type LessonDraft,
} from "@zoonk/core/brands/lesson-drafts/draft-contract";
import { toPlayableLesson } from "@zoonk/core/brands/lesson-drafts/to-playable";
import { TASK_WRAPPING_ACTION_CLASS, TaskActionLabel } from "@zoonk/learn/_components/task-layout";
import { UntrackedLearnProvider } from "@zoonk/learn/learn-provider";
import { ReturnLink } from "@zoonk/learn/shell/return-link";
import { COMPANY_SCREENS } from "@zoonk/player/lesson/company-screens";
import { LessonPlayerProvider } from "@zoonk/player/lesson/lesson-player-provider";
import { LessonPlayerShell } from "@zoonk/player/lesson/lesson-player-shell";
import { PREVIEW_LEARNER_ID, localAdapters } from "@zoonk/player/preview/preview-lesson";
import { VisitChoicesProvider } from "@zoonk/player/preview/visit-choices";
import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useRouter } from "next/navigation";
import { useMemo } from "react";

type DraftPlayerProps = {
  draft: LessonDraft;
  exitHref: string;
  id: string;
  pictures: readonly DraftPicture[];
};

function DraftVisit({ draft, exitHref, id, pictures }: DraftPlayerProps) {
  const t = useExtracted();
  const lesson = useMemo(() => toPlayableLesson({ draft, id, pictures }), [draft, id, pictures]);
  const adapters = useMemo(() => localAdapters(lesson), [lesson]);

  const back = (
    <ReturnLink
      className={cn(buttonVariants({ size: "xl", variant: "outline" }), TASK_WRAPPING_ACTION_CLASS)}
      data-slot="question-second-action"
      href={exitHref}
    >
      <TaskActionLabel>
        {t({
          description: "Ends trying a lesson, and goes back to where its writer is making it.",
          message: "Back to editing",
        })}
      </TaskActionLabel>
    </ReturnLink>
  );

  return (
    <LessonPlayerProvider
      adapters={adapters}
      companyScreens={COMPANY_SCREENS}
      lesson={lesson}
      linkComponent={ReturnLink}
      routes={{
        exit: exitHref,
        exitTo: null,
        mistakes: exitHref,
        nextLesson: null,
        seePlan: () => exitHref,
        signUp: exitHref,
      }}
      slots={{ productNext: back }}
      viewer={{ learnerId: PREVIEW_LEARNER_ID }}
    >
      <LessonPlayerShell />
    </LessonPlayerProvider>
  );
}

/**
 * A lesson as visitors play it, before it's live: nothing is counted or kept on this device, and its
 * button opens the company's address in a tab of its own, as a stranger would.
 */
export function DraftPlayer(props: DraftPlayerProps) {
  const { bfcacheId } = useRouter();

  return (
    <UntrackedLearnProvider>
      <VisitChoicesProvider>
        <DraftVisit key={bfcacheId} {...props} />
      </VisitChoicesProvider>
    </UntrackedLearnProvider>
  );
}
