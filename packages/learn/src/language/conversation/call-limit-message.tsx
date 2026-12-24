"use client";

import { useExtracted } from "next-intl";
import {
  type CallLimit,
  CallLimitNotice,
  HelpLimitWords,
  useCallLimitLine,
  useLiveLimit,
} from "../../_components/help-limit-notice";
import { GateWords, SignUpMainAction, SubscribeMainAction } from "../../_components/subscribe-gate";
import { useLearnRoutes } from "../../learn-context";
import { LearnLink } from "../../learn-link";
import { CallReason } from "../../live-call/call-reason";

/** What ran out, or once its day has come, that the call time is back. */
export function useCallLimitTitle(limit: CallLimit): string {
  const t = useExtracted();
  const opened = useLiveLimit(limit) === null;

  const titles = {
    day: t("No more calls today"),
    rolling30Days:
      limit.tier === "plus" ? t("This is paused for now") : t("You’ve used your call time"),
    total: t("Calls need a free account"),
  };

  return opened
    ? t({
        description:
          'The title over "You can try again now." once a call the learner\'s call time stopped can be made again.',
        message: "Your call time is back",
      })
    : titles[limit.period];
}

/** The call cap's words alone, for a place that draws its way on where its action was. */
function CallLimitWords({ limit }: { limit: CallLimit }) {
  return <GateWords title={useCallLimitTitle(limit)} {...useCallLimitLine(limit)} />;
}

export function CallLimitActions({ limit, writing }: { limit: CallLimit; writing: boolean }) {
  return (
    <>
      {writing && limit.tier !== "guest" ? (
        <HelpLimitWords
          limit={{ ...limit, availableAt: limit.availableAt ?? null, status: "limitReached" }}
        />
      ) : (
        <CallLimitWords limit={limit} />
      )}
      {limit.tier === "guest" && <SignUpMainAction />}
      {limit.tier === "free" && <SubscribeMainAction />}
    </>
  );
}

/** Never says how much call time a plan has. `untitled`: the screen's own title already says it. */
export function CallLimitReason({
  className,
  limit,
  role,
  untitled = false,
}: {
  className?: string;
  limit: CallLimit;
  role?: "alert";
  untitled?: boolean;
}) {
  const routes = useLearnRoutes();
  const title = useCallLimitTitle(limit);

  return (
    <CallReason className={className} role={role} title={untitled ? undefined : title}>
      <CallLimitNotice limit={limit} linkComponent={LearnLink} routes={routes} />
    </CallReason>
  );
}
