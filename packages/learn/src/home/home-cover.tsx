"use client";

import { type GoalStop } from "@zoonk/core/stops/goal-next-contract";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { PendingLink } from "@zoonk/ui/patterns/links/pending-link";
import { useExtracted } from "next-intl";
import { useState } from "react";
import {
  Cover,
  CoverActions,
  CoverArt,
  CoverBody,
  CoverLine,
  CoverProgress,
  type CoverSubject,
  CoverTag,
  CoverTitle,
} from "../_components/cover";
import { EnterButton, EnterLink } from "../_components/enter-button";
import { HeldLessonLine } from "../_components/held-lesson-line";
import {
  type LessonLimit,
  LimitMainLink,
  needsAccount,
  toLessonLimit,
  useHasWayOn,
} from "../_components/help-limit-notice";
import { OpeningWaitLine } from "../_components/opening-wait-line";
import { ChangeSaveError } from "../_components/save-error";
import { isLongStop } from "../_components/stop-copy";
import { useSlowWait } from "../_utils/use-slow-wait";
import { useStopFocus } from "../_utils/use-stop-focus";
import { useLearnRoutes } from "../learn-context";
import { getStopKind } from "../session/set-stops";
import { useSessionAction } from "../session/use-session-action";
import { useGoalSwitchPending } from "../shell/use-goal-switch";
import { FrequencyChip } from "../syllabus/frequency-chip";
import { useHome } from "./home-context";
import { useCoverWords } from "./use-cover-words";

function getSubject(stop: GoalStop): CoverSubject {
  const kind = getStopKind(stop);

  return kind === "lesson" ? { held: stop.hold !== null, kind, picture: stop.picture } : { kind };
}

/** The cover's shape for every state: what it's about, one line and its actions. */
export function CoverFrame({
  children,
  line,
  note,
  share = 0,
  subject,
  tag,
  title,
}: {
  /** The actions, the main one last. */
  children?: React.ReactNode;
  line?: React.ReactNode;
  /** Under the actions, what a press couldn't do. */
  note?: React.ReactNode;
  share?: number;
  subject: CoverSubject;
  tag?: React.ReactNode;
  title: string;
}) {
  return (
    <Cover>
      <CoverArt subject={subject}>{share > 0 && <CoverProgress share={share} />}</CoverArt>
      {tag && <CoverTag>{tag}</CoverTag>}
      <CoverBody>
        <CoverTitle>{title}</CoverTitle>
        <CoverLine>{line}</CoverLine>
        {children && <CoverActions>{children}</CoverActions>}
        {note && <div className="mt-2 text-sm">{note}</div>}
      </CoverBody>
    </Cover>
  );
}

function useStartLabel({ kind, status }: GoalStop): string {
  const t = useExtracted();

  if (status === "active") {
    return t("Continue");
  }

  return kind === "trickster"
    ? t({ description: "Button that starts the fight with the Trickster.", message: "Fight" })
    : t({
        description: "[start-button] Button that starts a learning activity.",
        message: "Start",
      });
}

/**
 * What takes a while, what the learner may not want now, and a topic they've shown they know can be
 * passed over from here.
 */
function offersSkip(stop: GoalStop): boolean {
  return stop.canSkip && (isLongStop(stop) || stop.kind === "review" || Boolean(stop.canSkipTopic));
}

/**
 * What a lesson teaches can run past the line's room, and the button under it never moves. Text set
 * larger, which leaves the cover fewer `rem`, gets the lines it needs.
 */
const LINE_CLASS =
  "line-clamp-2 @max-[20rem]/cover:line-clamp-none @min-[32rem]/cover:line-clamp-3";

function StopCover({ stop }: { stop: GoalStop }) {
  const t = useExtracted();
  const { actions, learn, rereading } = useHome();
  const label = useStartLabel(stop);
  const focus = useStopFocus();
  const switching = useGoalSwitchPending();
  const words = useCoverWords()(stop);
  const [skipped, setSkipped] = useState(false);
  const open = actions.open(stop);

  const start = useSessionAction({
    action: "start" in open ? open.start : () => Promise.resolve(true),
  });

  const skip = useSessionAction({
    action: async () => {
      const saved = await actions.skip(stop, stop.canSkipTopic ? "topic" : undefined);
      setSkipped(saved);
      return saved;
    },
  });

  const wait = useSlowWait(start.isPending);
  // The next cover comes with the page's next read, so the press stays busy until then.
  const isSkipping = skip.isPending || (skipped && rereading);

  return (
    <CoverFrame
      line={words.line && <span className={LINE_CLASS}>{words.line}</span>}
      note={
        (start.failed || skip.failed || wait !== "none") && (
          <>
            <OpeningWaitLine wait={wait} />
            {start.failed && (
              <ChangeSaveError>{t("We couldn’t open the next step. Try again.")}</ChangeSaveError>
            )}
            {skip.failed && <ChangeSaveError />}
          </>
        )
      }
      share={stop.status === "active" ? stop.answeredShare : 0}
      subject={getSubject(stop)}
      tag={stop.kind === "lesson" && learn.stage?.askedOften && <FrequencyChip frequency="high" />}
      title={words.title}
    >
      {(offersSkip(stop) || (stop.canSkip && start.failed)) && (
        <Button
          busy={isSkipping}
          disabled={start.isPending}
          focusableWhenDisabled
          onClick={skip.run}
          size="lg"
          variant="outline"
        >
          {stop.canSkipTopic
            ? t({
                description:
                  "Button beside Start on a lesson whose whole topic the learner has already shown they know: it takes all the topic's lessons off their plan.",
                message: "Skip topic",
              })
            : t("Skip")}
        </Button>
      )}

      {"href" in open ? (
        <EnterLink
          aria-description={words.title}
          enabled={!switching}
          href={open.href}
          lessonWritten={open.lessonWritten}
          ref={focus}
          size="lg"
        >
          {label}
        </EnterLink>
      ) : (
        <EnterButton
          aria-description={words.title}
          busy={start.isPending}
          disabled={isSkipping}
          onClick={start.run}
          ref={focus}
          size="lg"
        >
          {start.failed ? t("Try again") : label}
        </EnterButton>
      )}
    </CoverFrame>
  );
}

/** The next lesson keeps its place while a cap holds it: when more come back, and the way on. */
export function HeldCover({
  limit,
  subject,
  title,
}: {
  limit: LessonLimit;
  subject: CoverSubject;
  title: string;
}) {
  const t = useExtracted();
  const routes = useLearnRoutes();
  const hasWayOn = useHasWayOn();

  return (
    <CoverFrame line={<HeldLessonLine limit={limit} />} subject={subject} title={title}>
      {hasWayOn(limit) && (
        <>
          {needsAccount(limit) && (
            <PendingLink
              className={buttonVariants({ size: "lg", variant: "outline" })}
              href={routes.signUp}
            >
              {t("Log in")}
            </PendingLink>
          )}
          <LimitMainLink limit={limit} size="lg" />
        </>
      )}
    </CoverFrame>
  );
}

/** The goal has lessons left and the next ones aren't outlined: being got ready, or asked for here. */
function OutlineCover({ stop }: { stop: GoalStop }) {
  const t = useExtracted();
  const { actions, rereading } = useHome();
  const [asked, setAsked] = useState(false);

  const { failed, isPending, run } = useSessionAction({
    action: async () => {
      const prepared = await actions.prepare();
      setAsked(prepared);
      return prepared;
    },
  });

  const isWriting = stop.wait === "writing";

  return (
    <CoverFrame
      line={<span role="status">{isWriting ? t("Getting your next lessons ready…") : null}</span>}
      note={failed && <ChangeSaveError />}
      subject={getSubject(stop)}
      title={t("Your next lessons")}
    >
      <EnterButton busy={isWriting || isPending || (asked && rereading)} onClick={run} size="lg">
        {t({
          description: "Button that asks for the next lessons to be made ready.",
          message: "Get lessons",
        })}
      </EnterButton>
    </CoverFrame>
  );
}

/** What comes next in the goal, whatever it is, with its one button. */
export function NextCover({ stop }: { stop: GoalStop }) {
  const words = useCoverWords();

  if (stop.hold) {
    return (
      <HeldCover
        limit={toLessonLimit(stop.hold)}
        subject={getSubject(stop)}
        title={words(stop).title}
      />
    );
  }

  return stop.kind === "lesson" && !stop.lessonId ? (
    <OutlineCover stop={stop} />
  ) : (
    <StopCover stop={stop} />
  );
}
