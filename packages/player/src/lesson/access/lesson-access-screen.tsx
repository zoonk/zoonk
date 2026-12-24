"use client";

import { isRollingCap } from "@zoonk/learn/_components/comes-back-words";
import { EnterButton, EnterLink } from "@zoonk/learn/_components/enter-button";
import {
  type LessonLimit,
  useFreeLessonReady,
  useLessonLimitWords,
} from "@zoonk/learn/_components/help-limit-notice";
import { LessonAllowance } from "@zoonk/learn/_components/lesson-allowance";
import { TaskActionBar, TaskActions } from "@zoonk/learn/_components/task-layout";
import { useReportShownFailure } from "@zoonk/learn/_utils/use-report-shown-failure";
import { TitleBuddy } from "@zoonk/learn/today/today-at-rest";
import { buttonVariants } from "@zoonk/ui/components/button";
import { CircleAlertIcon, HourglassIcon, UserRoundPlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect } from "react";
import { PlayerContentFrame } from "../../components/step-layouts";
import { useLessonPlayer, useLessonPlayerConfig } from "../lesson-player-context";
import { type LessonRunRefusal } from "../lesson-player-types";
import { AccessLayout, LessonSlowDown } from "./lesson-slow-down";

/** Sign-in leaves the app's router, so it's a full page load. */
function PageLink({ children, ...props }: React.ComponentProps<"a">) {
  return <a {...props}>{children}</a>;
}

function SlowDown({ retryAfterSeconds }: { retryAfterSeconds: number }) {
  const { actions } = useLessonPlayer();
  return <LessonSlowDown onRetry={actions.retryStart} retryAfterSeconds={retryAfterSeconds} />;
}

type ReachedLimit = Extract<LessonLimit, { status: "limitReached" }>;

function useStillFreeLine(limit: ReachedLimit): string {
  const t = useExtracted();
  const { line = "" } = useLessonLimitWords(limit);

  return `${t("You can still review and practice your mistakes.")} ${line}`;
}

/** Once new lessons open, a gate offers to start the lesson; the server decides again. */
function StartAgainButton() {
  const t = useExtracted();
  const { actions } = useLessonPlayer();

  return (
    <EnterButton onClick={actions.retryStart}>
      {t({
        description: "[start-button] Begins an activity, lesson, goal, or other learning flow.",
        message: "Start",
      })}
    </EnterButton>
  );
}

/** The free way on beside the gate's main action: the mistakes, which need no new lesson. */
function PracticeMistakesLink() {
  const t = useExtracted();
  const { linkComponent: LinkComponent, routes } = useLessonPlayerConfig();

  return (
    <LinkComponent
      className={buttonVariants({ size: "xl", variant: "outline" })}
      href={routes.mistakes}
    >
      {t({
        description: "Opens practice on the mistakes that are ready to fix.",
        id: "practiceMistakesAction",
        message: "Practice mistakes",
      })}
    </LinkComponent>
  );
}

/**
 * The free lessons' gate: the buddy asleep over what ran out, the lessons left as cells with the
 * day more come back, and the bar's two ways on. Once the next lesson is back the buddy wakes and
 * the cells go, since none of them says what's open now.
 */
function FreeLessonsLayout({
  action,
  limit,
  ready,
  title,
  total,
}: {
  action: React.ReactNode;
  limit: ReachedLimit;
  ready: boolean;
  title: string;
  total: number | null;
}) {
  const { buddy } = useLessonPlayerConfig();

  return (
    <>
      <PlayerContentFrame
        className="flex flex-1 flex-col gap-6 pt-4 pb-8"
        data-slot="lesson-access"
      >
        <div className="flex flex-col" role="status">
          <TitleBuddy buddy={buddy ?? null} sleeping={!ready} />
          <h2 className="text-title">{title}</h2>
        </div>

        {isRollingCap(limit) && !ready && total !== null && (
          <LessonAllowance allowance={{ left: 0, total }} limit={limit} />
        )}
      </PlayerContentFrame>

      <TaskActionBar data-slot="lesson-access-bar">
        <TaskActions>
          <PracticeMistakesLink />
          {action}
        </TaskActions>
      </TaskActionBar>
    </>
  );
}

/** The gate: what a free learner reads when a new lesson needs a subscription. */
function SubscribeGateScreen({ limit, total }: { limit: ReachedLimit; total: number | null }) {
  const t = useExtracted();
  const { title = "" } = useLessonLimitWords(limit);
  const ready = useFreeLessonReady(limit);
  const { linkComponent: LinkComponent, routes, track } = useLessonPlayerConfig();

  useEffect(() => {
    track({ name: "Subscription Gate Shown" });
  }, [track]);

  const action = ready ? (
    <StartAgainButton />
  ) : (
    routes.upgrade && (
      <EnterLink href={routes.upgrade} link={LinkComponent}>
        {t("Subscribe")}
      </EnterLink>
    )
  );

  return (
    <FreeLessonsLayout action={action} limit={limit} ready={ready} title={title} total={total} />
  );
}

function SubscriberLimitReached({ limit }: { limit: ReachedLimit }) {
  const t = useExtracted();
  const { title = "" } = useLessonLimitWords(limit);
  const stillFree = useStillFreeLine(limit);
  const ready = useFreeLessonReady(limit);
  const { linkComponent: LinkComponent, routes } = useLessonPlayerConfig();

  return (
    <AccessLayout
      actions={
        ready ? (
          <StartAgainButton />
        ) : (
          <EnterLink href={routes.exit} link={LinkComponent}>
            {t("Back")}
          </EnterLink>
        )
      }
      description={ready ? undefined : stillFree}
      icon={<HourglassIcon aria-hidden="true" />}
      title={title}
    />
  );
}

function GuestLimitReached({ limit }: { limit: ReachedLimit }) {
  const t = useExtracted();
  const { title = "" } = useLessonLimitWords(limit);
  const { routes } = useLessonPlayerConfig();

  return (
    <AccessLayout
      actions={
        <div className="flex w-full flex-col items-center gap-2 *:first:w-full lg:w-auto">
          <EnterLink href={routes.signUp} link={PageLink}>
            {t("Create a free account")}
          </EnterLink>
          <PageLink className={buttonVariants({ variant: "ghost" })} href={routes.signUp}>
            {t("Log in")}
          </PageLink>
        </div>
      }
      description={t("Everything you learned comes with you.")}
      icon={<UserRoundPlusIcon aria-hidden="true" />}
      title={title}
    />
  );
}

type LimitRefusal = Extract<LessonRunRefusal, { reason: "limitReached" }>;

function LimitReached({ refusal }: { refusal: LimitRefusal }) {
  if ("period" in refusal) {
    const { reason: _reason, total, ...rolling } = refusal;
    const limit: ReachedLimit = { ...rolling, status: "limitReached" };

    return limit.tier === "plus" ? (
      <SubscriberLimitReached limit={limit} />
    ) : (
      <SubscribeGateScreen limit={limit} total={total} />
    );
  }

  const { reason: _reason, ...rest } = refusal;
  const limit: ReachedLimit = { ...rest, status: "limitReached" };

  if (limit.tier === "guest") {
    return <GuestLimitReached limit={limit} />;
  }

  return limit.tier === "free" ? (
    <SubscribeGateScreen limit={limit} total={null} />
  ) : (
    <SubscriberLimitReached limit={limit} />
  );
}

function StartFailed() {
  const t = useExtracted();
  const { actions } = useLessonPlayer();

  useReportShownFailure("a lesson that didn't open");

  return (
    <AccessLayout
      actions={<EnterButton onClick={actions.retryStart}>{t("Try again")}</EnterButton>}
      description={t("Nothing was lost. Try again in a moment.")}
      icon={<CircleAlertIcon aria-hidden="true" />}
      title={t("We couldn’t open this lesson")}
    />
  );
}

function Unavailable({
  refusal,
}: {
  refusal: Extract<LessonRunRefusal, { reason: "failed" | "notFound" | "unauthorized" }>;
}) {
  const t = useExtracted();
  const { linkComponent, routes } = useLessonPlayerConfig();

  if (refusal.reason === "failed") {
    return <StartFailed />;
  }

  if (refusal.reason === "notFound") {
    return (
      <AccessLayout
        actions={
          <EnterLink href="/today" link={linkComponent}>
            {t("Today")}
          </EnterLink>
        }
        description={t("The link may be old or mistyped.")}
        heading="h1"
        icon={<CircleAlertIcon aria-hidden="true" />}
        title={t("This lesson isn’t available")}
      />
    );
  }

  return (
    <AccessLayout
      actions={
        <EnterLink href={routes.signUp} link={PageLink}>
          {t("Log in")}
        </EnterLink>
      }
      icon={<CircleAlertIcon aria-hidden="true" />}
      title={t("You’ve been logged out")}
    />
  );
}

export function LessonAccessScreen({ refusal }: { refusal: LessonRunRefusal }) {
  if (refusal.reason === "slowDown") {
    return <SlowDown retryAfterSeconds={refusal.retryAfterSeconds} />;
  }

  if (refusal.reason === "limitReached") {
    return <LimitReached refusal={refusal} />;
  }

  return <Unavailable refusal={refusal} />;
}
