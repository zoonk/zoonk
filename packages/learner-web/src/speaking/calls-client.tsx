"use client";

import { type CallHistory } from "@zoonk/core/language/conversations/call-page-contract";
import { YourCallsScreen } from "@zoonk/learn/language/exam-speaking/your-calls";
import { MENU_URLS } from "../lib/menu-urls";
import { loadCalls } from "./load-calls";

export function CallsClient({ goalId, history }: { goalId: string; history: CallHistory }) {
  return (
    <YourCallsScreen
      backHref={MENU_URLS.speaking}
      history={history}
      more={(cursor) => loadCalls({ cursor, goalId })}
      resultHref={(id) => `/conversation/${id}?from=calls`}
    />
  );
}
