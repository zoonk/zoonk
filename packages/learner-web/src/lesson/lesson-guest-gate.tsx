"use client";

import { TaskActionBar, TaskActions } from "@zoonk/learn/_components/task-layout";
import { useReportShownFailure } from "@zoonk/learn/_utils/use-report-shown-failure";
import { ONBOARDING_ACTION_LINK_CLASS } from "@zoonk/learn/onboarding/onboarding-frame";
import { Button } from "@zoonk/ui/components/button";
import { Spinner } from "@zoonk/ui/components/spinner";
import { LogInIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent, useReducer, useTransition } from "react";
import { CurrentPageLoginLink } from "../components/current-page-login-link";
import { useRouter } from "../i18n/navigation";
import { ensureGuestSession } from "../lib/guest/ensure-guest-session";
import { LessonRouteFrame } from "./lesson-route-frame";

type GatePhase = "failed" | "opening" | "refreshing";

type GateAction =
  | { guest: Awaited<ReturnType<typeof ensureGuestSession>>; type: "opened" }
  | { type: "retry" };

function gateReducer(_phase: GatePhase, action: GateAction): GatePhase {
  if (action.type === "retry") {
    return "opening";
  }

  return action.guest.status === "ready" ? "refreshing" : "failed";
}

function useOpenAsGuest() {
  const router = useRouter();
  const [phase, dispatch] = useReducer(gateReducer, "opening");
  const [isRefreshing, startTransition] = useTransition();

  const open = useEffectEvent(async () => {
    const guest = await ensureGuestSession();
    dispatch({ guest, type: "opened" });

    if (guest.status === "ready") {
      startTransition(() => router.refresh());
    }
  });

  useEffect(() => {
    if (phase === "opening") {
      void open();
    }
  }, [phase]);

  const failed = phase === "failed" || (phase === "refreshing" && !isRefreshing);

  return { failed, retry: () => dispatch({ type: "retry" }) };
}

/** A lesson's screens load only with a session, so they can't be scraped from the page. */
export function LessonGuestGate({
  exitHref,
  lesson,
}: {
  exitHref: string;
  lesson: { description: string; title: string };
}) {
  const t = useExtracted();
  const { failed, retry } = useOpenAsGuest();

  useReportShownFailure(failed ? "a lesson that didn't open" : null);

  return (
    <LessonRouteFrame
      exitHref={exitHref}
      footer={
        failed && (
          <TaskActionBar>
            <TaskActions>
              <CurrentPageLoginLink
                className={ONBOARDING_ACTION_LINK_CLASS.other}
                icon={<LogInIcon aria-hidden="true" />}
              >
                {t("Log in")}
              </CurrentPageLoginLink>
              {failed && (
                <Button className="flex-1" onClick={retry} size="xl">
                  {t("Try again")}
                </Button>
              )}
            </TaskActions>
          </TaskActionBar>
        )
      }
      lesson={lesson}
    >
      {failed && (
        <p className="text-sm" role="alert">
          {t("We couldn’t open the lesson. Try again, or log in to keep going.")}
        </p>
      )}
      {!failed && (
        <p
          aria-live="polite"
          className="text-muted-foreground flex items-center gap-2 text-sm"
          role="status"
        >
          <Spinner />
          {t("Opening your lesson")}
        </p>
      )}
    </LessonRouteFrame>
  );
}
