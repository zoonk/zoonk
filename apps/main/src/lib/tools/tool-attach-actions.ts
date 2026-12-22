"use client";

import { shrinkPhoto } from "@/lib/uploads/shrink-photo";
import {
  type AttachOutcome,
  type GoalAttachActions,
} from "@zoonk/learn/onboarding/onboarding-actions";
import {
  attachGoalFile,
  attachGoalLink,
  attachGoalText,
  readUploadStatus,
} from "@zoonk/learner-web/lib/goals/goal-uploads";
import { ensureGuestSession } from "@zoonk/learner-web/lib/guest/ensure-guest-session";

/** A visitor becomes a guest at their first file, so the file is theirs and moves to their account. */
async function asGuest(attach: () => Promise<AttachOutcome>): Promise<AttachOutcome> {
  const guest = await ensureGuestSession();
  return guest.status === "ready" ? attach() : { status: "failed" };
}

/** A free tool's paperclip: a guest may add a photo or a page, and a photo shrinks before it's sent. */
export const TOOL_ATTACH_ACTIONS: GoalAttachActions = {
  file: ({ file, language }) =>
    asGuest(async () => attachGoalFile({ file: await shrinkPhoto(file), guest: true, language })),
  link: (input) => asGuest(() => attachGoalLink(input)),
  readStatus: readUploadStatus,
  text: (input) => asGuest(() => attachGoalText(input)),
};
