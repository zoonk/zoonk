"use client";

import {
  type AttachOutcome,
  type GoalAttachActions,
} from "@zoonk/learn/onboarding/onboarding-actions";
import { safeAsync } from "@zoonk/utils/error";
import { ensureGuestSession } from "../guest/ensure-guest-session";

/** Loaded with the first file, link or long text, since most people who see a box only read or type. */
const loadUploads = () => import("./goal-uploads");

/** A visitor becomes a guest at their first file, so the file is theirs and moves to their account. */
async function asGuest(attach: () => Promise<AttachOutcome>): Promise<AttachOutcome> {
  const guest = await ensureGuestSession();
  return guest.status === "ready" ? attach() : { status: "failed" };
}

/** A free tool's paperclip, and a company page's: a guest may add a photo or a page, and a photo shrinks before it's sent. */
export const GUEST_ATTACH_ACTIONS: GoalAttachActions = {
  file: ({ file, language }) =>
    asGuest(async () => {
      const [{ attachGoalFile }, { shrinkPhoto }] = await Promise.all([
        loadUploads(),
        import("./shrink-photo"),
      ]);

      return attachGoalFile({ file: await shrinkPhoto(file), guest: true, language });
    }),
  link: (input) => asGuest(async () => (await loadUploads()).attachGoalLink(input)),
  readStatus: async (sourceId) => {
    // Null is asked again, as when the server couldn't be reached.
    const { data: uploads } = await safeAsync(loadUploads);
    return uploads ? uploads.readUploadStatus(sourceId) : null;
  },
  text: (input) => asGuest(async () => (await loadUploads()).attachGoalText(input)),
};
