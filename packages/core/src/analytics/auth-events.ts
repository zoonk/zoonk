import "server-only";
import { type AuthEvent } from "@zoonk/auth/auth-events";
import { type Filter, db } from "@zoonk/db";
import { after } from "next/server";
import { type AnalyticsEvent } from "./events";
import { trackLearnerEvents } from "./track-learner-event";

async function hasGuestLearning(userId: string): Promise<boolean> {
  const where = { userId } satisfies Filter<"goals">;

  const [goal, event] = await Promise.all([
    db.query.goals.findFirst({ columns: { id: true }, where }),
    db.query.learningEvents.findFirst({ columns: { id: true }, where }),
  ]);

  return Boolean(goal ?? event);
}

async function toAnalyticsEvent(event: AuthEvent): Promise<AnalyticsEvent> {
  if (event.name === "sign-in") {
    return { name: "Sign In Method Chosen", properties: { method: event.method } };
  }

  return {
    name: "Sign Up Completed",
    properties: { from_guest: await hasGuestLearning(event.userId) },
  };
}

export function trackAuthEvent(event: AuthEvent): void {
  after(async () => {
    await trackLearnerEvents({ events: [await toAnalyticsEvent(event)], userId: event.userId });
  });
}
