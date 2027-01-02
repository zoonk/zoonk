import "server-only";
import { registerEvaluationRunSink } from "@zoonk/ai/evaluate/evaluation-run-sink";
import { registerAiGenerationSink } from "@zoonk/ai/provenance/ai-generation-sink";
import { registerAuthEventSink } from "@zoonk/auth/auth-events";
import { registerCompanyLeaver } from "@zoonk/auth/company-leaver";
import { registerGuestLinkSink } from "@zoonk/auth/guests/guest-link-sink";
import { registerOwedWorkStarter } from "@zoonk/auth/owed-work";
import { registerCompanyEventHandler } from "@zoonk/auth/stripe/company-events";
import {
  registerPlusEndSink,
  registerPlusGrantSink,
  registerSubscriptionChangeSink,
} from "@zoonk/auth/stripe/subscription-events";

/**
 * For instrumentation's `register()`, which runs before the first request of every server, each
 * region's proxy included. A sink loads its code on its first event, so startup stays light.
 */
export function registerServerSinks(): void {
  registerAiGenerationSink("ai-calls", async (generation) => {
    const { logAiCall } = await import("./ai-calls/ai-call-log");
    return logAiCall(generation);
  });

  registerAuthEventSink(async (event) => {
    const { trackAuthEvent } = await import("./analytics/auth-events");
    trackAuthEvent(event);
  });

  registerOwedWorkStarter(async (userId) => {
    const [{ after }, { startFollowUps }] = await Promise.all([
      import("next/server"),
      import("./follow-ups/follow-up-starter"),
    ]);

    after(() => startFollowUps(userId));
  });

  registerGuestLinkSink(async () => {
    const [
      { issueCertificates },
      { sponsorHeldGoals },
      { settleOnboardingMissions },
      { recordPlannedGoalLessons },
    ] = await Promise.all([
      import("./certificates/_utils/issue-certificates"),
      import("./entitlements/sponsor-held-goals"),
      import("./onboarding-missions/settle-onboarding-missions"),
      import("./follow-ups/owe-goal-lessons"),
    ]);

    return async (tx, { goalIds, userId }) => {
      await issueCertificates(tx, { now: new Date(), userId });
      await sponsorHeldGoals(tx, userId);
      await settleOnboardingMissions(tx, { userId });
      return recordPlannedGoalLessons(tx, { goalIds, userId });
    };
  });

  registerPlusGrantSink(async (tx, userId) => {
    const { owePlusStart } = await import("./subscriptions/owe-plus-change");
    await owePlusStart(tx, userId);
  });

  registerPlusEndSink(async (tx, userId) => {
    const { owePlusEnd } = await import("./subscriptions/owe-plus-change");
    await owePlusEnd(tx, userId);
  });

  registerCompanyEventHandler(async (event, kind) => {
    if (kind === "school") {
      const { handleSchoolEvent } = await import("./schools/billing/sync-card-plan");
      await handleSchoolEvent(event);
      return;
    }

    const { handleCompanyEvent } = await import("./brands/billing/handle-company-event");
    await handleCompanyEvent(event);
  });

  registerCompanyLeaver(async (tx, userId) => {
    const { leaveEveryCompany } = await import("./companies/leave-with-account");
    await leaveEveryCompany(tx, userId);
  });

  registerSubscriptionChangeSink(async (change) => {
    const { trackSubscriptionChange } = await import("./analytics/subscription-events");
    await trackSubscriptionChange(change);
  });

  registerEvaluationRunSink(async (run) => {
    const { recordEvaluationRun } = await import("./evaluation-runs/evaluation-run-log");
    await recordEvaluationRun(run);
  });
}
