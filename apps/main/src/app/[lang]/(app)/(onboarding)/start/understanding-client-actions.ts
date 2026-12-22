import { type UnderstandingActions } from "@zoonk/learn/onboarding/onboarding-actions";
import { ensureGuestSession } from "@zoonk/learner-web/lib/guest/ensure-guest-session";
import { noteAppWrite } from "@zoonk/learner-web/lib/http/app-write-ledger";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import {
  getUnderstandingAction,
  retryUnderstandingAction,
  reviseUnderstandingAction,
  startUnderstandingAction,
} from "./understanding-actions";

/** On its own, so the home page's goal box loads only this when a visitor sends a goal. */
export const WEB_UNDERSTANDING_ACTIONS: UnderstandingActions = {
  get: getUnderstandingAction,
  retry: retryUnderstandingAction,
  revise: ({ draftId, edit }) => noteAppWrite(reviseUnderstandingAction(draftId, edit)),
  start: async (input) => {
    const guest = await ensureGuestSession();

    if (guest.status === "ready") {
      return noteAppWrite(startUnderstandingAction({ ...input, timeZone: getLocalTimeZone() }));
    }

    return { status: "failed" };
  },
};
