"use client";

import { MY_COMPANY_PATH } from "@/lib/company-paths";
import {
  type ContentFeedbackAdapters,
  ContentFeedbackProvider,
} from "@zoonk/learn/feedback/content-feedback-provider";
import { type LearnAdapters, LearnProvider } from "@zoonk/learn/learn-provider";
import { loadCountries } from "@zoonk/learner-web/lib/countries/load-countries";
import { readMyEmailAction, writeToUsAction } from "./talk-to-us-actions";
import { TeamsLink } from "./teams-link";

const ADAPTERS: LearnAdapters = {
  // What somebody presses at work is never recorded.
  analytics: { track: () => null },
  linkComponent: TeamsLink,
  loadCountries,
  // The kit names a learner's tabs, which this app doesn't have.
  routes: {
    buddy: MY_COMPANY_PATH,
    journey: MY_COMPANY_PATH,
    signUp: "/login",
    today: MY_COMPANY_PATH,
  },
};

const FEEDBACK: ContentFeedbackAdapters = {
  getViewerEmail: readMyEmailAction,
  platform: "web",
  sendMessage: writeToUsAction,
};

/** Around every signed-in screen. */
export function TeamsProviders({ children }: { children: React.ReactNode }) {
  return (
    <LearnProvider adapters={ADAPTERS}>
      <ContentFeedbackProvider adapters={FEEDBACK}>{children}</ContentFeedbackProvider>
    </LearnProvider>
  );
}
