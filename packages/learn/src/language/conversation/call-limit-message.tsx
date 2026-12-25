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

/** What ran out, or once its day has come, that the call time is back. */
export function useCallLimitTitle(limit: CallLimit): string {
  const t = useExtracted();
  const opened = useLiveLimit(limit) === null;

  const titles = {
    day: t("No more calls today"),
    rolling30Days: t("You’ve used your call time"),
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

/** The line and the way on, under a screen's title that already says what ran out. */
export function CallLimitReason({ limit }: { limit: CallLimit }) {
  const routes = useLearnRoutes();
  return <CallLimitNotice limit={limit} linkComponent={LearnLink} routes={routes} />;
}
