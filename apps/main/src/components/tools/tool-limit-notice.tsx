"use client";

import { InheritedLearnMessages } from "@/i18n/learn-messages/learn-messages";
import { ToolLimitNotice as Notice, type ToolLimit } from "@zoonk/learn/tools/tool-limit";
import { MainLearnProvider } from "@zoonk/learner-web/components/learn/main-learn-provider";

/**
 * A free tool's cap, loaded only once a send is refused. A page outside the app carries only its
 * own words, so it brings the app's catalog and adapters along.
 */
export function ToolLimitNotice({ limit, standalone }: { limit: ToolLimit; standalone: boolean }) {
  const notice = (
    <div role="alert">
      <Notice limit={limit} />
    </div>
  );

  if (!standalone) {
    return notice;
  }

  return (
    <InheritedLearnMessages>
      <MainLearnProvider>{notice}</MainLearnProvider>
    </InheritedLearnMessages>
  );
}
