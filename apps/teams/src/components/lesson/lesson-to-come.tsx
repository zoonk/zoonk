"use client";

import { TeamsLink } from "@/components/app/teams-link";
import { useChange } from "@/components/use-change";
import { askForLessonAction } from "@/lib/actions/given-actions";
import { getGivenPath } from "@/lib/learn-paths";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { TaskClose } from "@zoonk/learn/_components/task-close";
import {
  TaskHeader,
  TaskHeaderBar,
  TaskHeaderSide,
  TaskHeaderTitle,
} from "@zoonk/learn/_components/task-header";
import {
  TaskActionBar,
  TaskActions,
  TaskBody,
  TaskHeaderMiddle,
} from "@zoonk/learn/_components/task-layout";
import { MomentHeader } from "@zoonk/learn/session/moment-header";
import { RefreshUntilReady } from "@zoonk/learner-web/lib/http/refresh-until-ready";
import { Spinner } from "@zoonk/ui/components/spinner";
import { useExtracted } from "next-intl";

/**
 * A lesson nobody wrote yet. Whoever goes from one to the next rarely sees it, since each is asked for a few before
 * its turn. One that couldn't be written waits here for somebody to ask again.
 */
export function LessonToCome({
  canAsk,
  company,
  courseTitle,
  givenId,
  isGoing,
  lessonId,
  title,
}: {
  /** A company's test is for whoever runs its courses to have written. */
  canAsk: boolean;
  company: string;
  courseTitle: string;
  givenId: string;
  isGoing: boolean;
  lessonId: string;
  title: string;
}) {
  const t = useExtracted();
  // What stands in the way is the company's to know: its plan, its limit or its bill.
  const cannot = t({
    description:
      "Somebody asked for a lesson their company gave them, and it can't be written for now.",
    message: "This lesson can’t be written for now. Tell whoever gave you the course.",
  });

  const { change, pending } = useChange();
  const isWaiting = isGoing || pending;

  return (
    <div className="bg-background flex min-h-dvh flex-col">
      <TaskHeader className="bg-background sticky top-0">
        <TaskHeaderBar>
          <TaskHeaderSide align="start">
            <TaskClose href={getGivenPath(company, givenId)} link={TeamsLink} />
          </TaskHeaderSide>
          <TaskHeaderMiddle>
            <TaskHeaderTitle heading title={courseTitle} />
          </TaskHeaderMiddle>
          <TaskHeaderSide align="end" />
        </TaskHeaderBar>
      </TaskHeader>
      <main className="flex flex-1 flex-col">
        <TaskBody>
          <MomentHeader
            detail={
              isWaiting
                ? t({
                    description: "Under a lesson's name while it's being written.",
                    message: "Being written now. It opens by itself.",
                  })
                : t({
                    description: "Under a lesson's name: nobody has written it yet.",
                    message: "Not written yet",
                  })
            }
            title={title}
          >
            {isGoing && (
              <>
                <Spinner aria-hidden="true" className="size-5" />
                <RefreshUntilReady again={t("Check again")} />
              </>
            )}
          </MomentHeader>
        </TaskBody>
      </main>
      {!isGoing && canAsk && (
        <TaskActionBar>
          <TaskActions>
            <EnterButton
              busy={pending}
              onClick={() =>
                change(() => askForLessonAction(company, { givenId, lessonId }), {
                  refusals: { limitFull: cannot, noPlan: cannot, paused: cannot },
                })
              }
            >
              {t({
                description: "A button. Has a lesson written that nobody has written yet.",
                message: "Get it ready",
              })}
            </EnterButton>
          </TaskActions>
        </TaskActionBar>
      )}
    </div>
  );
}
