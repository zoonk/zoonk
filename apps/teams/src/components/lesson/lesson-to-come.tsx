"use client";

import { TeamsLink } from "@/components/app/teams-link";
import { useChange } from "@/components/use-change";
import { askForLessonAction } from "@/lib/actions/given-actions";
import { getGivenPath } from "@/lib/learn-paths";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { Stage, StageObject } from "@zoonk/learn/_components/stage";
import { StopTile } from "@zoonk/learn/_components/stop-tile";
import { TaskClose } from "@zoonk/learn/_components/task-close";
import {
  TaskHeader,
  TaskHeaderBar,
  TaskHeaderSide,
  TaskHeaderTitle,
} from "@zoonk/learn/_components/task-header";
import { TaskActionBar, TaskActions, TaskHeaderMiddle } from "@zoonk/learn/_components/task-layout";
import { StopWords } from "@zoonk/learn/session/next-stop-words";
import { RefreshUntilReady } from "@zoonk/learner-web/lib/http/refresh-until-ready";
import { Spinner } from "@zoonk/ui/components/spinner";
import { useExtracted } from "next-intl";

type ToCome = {
  canAsk: boolean;
  courseTitle: string;
  description: string;
  isFailed: boolean;
  isGoing: boolean;
  title: string;
};

/** The room it takes is there from the start, so nothing moves as the wait begins. */
function Wait() {
  const t = useExtracted();

  return (
    <div className="flex flex-col items-center gap-3">
      <p className="text-muted-foreground flex items-center gap-2 text-base" role="status">
        <Spinner aria-hidden="true" className="size-5" />
        {t("Writing your lesson")}
      </p>
      <RefreshUntilReady again={t("Check again")} />
    </div>
  );
}

/**
 * A lesson nobody has written yet, drawn as zoonk.com draws one: the lesson itself and Start, whose press has it
 * written. Whoever goes from one to the next rarely sees it, since each is asked for a few before its turn.
 */
export function LessonToCome({
  company,
  givenId,
  lesson: { canAsk, courseTitle, description, isFailed, isGoing, title },
  lessonId,
}: {
  company: string;
  givenId: string;
  lesson: ToCome;
  lessonId: string;
}) {
  const t = useExtracted();
  const { change, pending } = useChange();
  const failed = isFailed && !isGoing && canAsk;

  // What stands in the way is the company's to know: its plan, its limit or its bill.
  const cannot = t({
    description:
      "Somebody asked for a lesson their company gave them, and it can't be written for now.",
    message: "This lesson can’t be written for now. Tell whoever gave you the course.",
  });

  return (
    <div className="bg-background flex h-dvh flex-col">
      <TaskHeader className="bg-background sticky top-0">
        <TaskHeaderBar>
          <TaskHeaderSide align="start">
            <TaskClose href={getGivenPath(company, givenId)} link={TeamsLink} />
          </TaskHeaderSide>
          <TaskHeaderMiddle>
            <TaskHeaderTitle heading={false} title={courseTitle} />
          </TaskHeaderMiddle>
          <TaskHeaderSide align="end" />
        </TaskHeaderBar>
      </TaskHeader>
      <main className="flex min-h-0 flex-1 flex-col">
        <Stage>
          <StageObject>
            <StopTile failed={failed} kind="lesson" />
          </StageObject>
          <StopWords
            failed={failed}
            isReady={!failed && !isGoing}
            stop={{ facts: null, kind: "lesson", lessonId, line: description, title }}
            written={false}
          >
            {isGoing && <Wait />}
            {!isGoing && !canAsk && (
              <p className="text-muted-foreground text-center text-base">
                {t("This lesson isn’t ready yet")}
              </p>
            )}
          </StopWords>
        </Stage>
      </main>
      {canAsk && (
        <TaskActionBar>
          <TaskActions>
            <EnterButton
              busy={pending}
              className={isGoing ? "invisible" : undefined}
              disabled={isGoing}
              onClick={() =>
                change(() => askForLessonAction(company, { givenId, lessonId }), {
                  refusals: {
                    limitFull: cannot,
                    noPlan: cannot,
                    paused: cannot,
                    tooMany: t("That’s a lot for one day. Try again tomorrow."),
                  },
                })
              }
            >
              {failed
                ? t("Try again")
                : t({
                    description: "[start-button] Button that starts a learning activity.",
                    message: "Start",
                  })}
            </EnterButton>
          </TaskActions>
        </TaskActionBar>
      )}
    </div>
  );
}
