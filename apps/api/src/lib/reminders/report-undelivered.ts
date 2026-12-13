import { reportFailure } from "@zoonk/utils/logger";

/**
 * One Sentry issue per provider and kind of failure. `refused`: the provider answered that it didn't
 * take the reminder. `errored`: sending failed before an answer, such as a network or credentials
 * error.
 */
const FAILURE_KEYS = {
  apns: { errored: "apns:errored", refused: "apns:refused" },
  fcm: { errored: "fcm:errored", refused: "fcm:refused" },
  zeptomail: { errored: "zeptomail:errored", refused: "zeptomail:refused" },
} as const;

type ReminderProvider = keyof typeof FAILURE_KEYS;
type DeliveryFailure = keyof (typeof FAILURE_KEYS)[ReminderProvider];

/**
 * A reminder that will never be sent again: we don't retry these, so the learner misses today's.
 * Answers that only drop a phone or ask us to wait aren't failures and never come here.
 */
export function reportUndeliveredReminder({
  error,
  failure,
  provider,
  reason,
  status,
}: {
  error?: unknown;
  failure: DeliveryFailure;
  provider: ReminderProvider;
  reason?: string | null;
  status?: number;
}): void {
  reportFailure("A study reminder couldn't be delivered", {
    error,
    key: FAILURE_KEYS[provider][failure],
    tags: {
      ...(status !== undefined && { "http.status": String(status) }),
      ...(reason && { "provider.reason": reason }),
    },
  });
}
