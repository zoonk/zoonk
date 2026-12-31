import "server-only";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { after } from "next/server";
import { askApi } from "../../follow-ups/ask-api";

type DuePath =
  | "school-asks"
  | "school-content"
  | "school-drafts"
  | "school-messages"
  | "school-rounds"
  | "school-topics"
  | "school-writing";

/**
 * Asks the API to do what a change just owed. It's owed in the change's own transaction and the API looks for
 * it anyway, so a failure here only costs the wait until then.
 */
function startDueWork(path: DuePath, input: { at?: string } = {}): void {
  after(async () => {
    const { error } = await safeAsync(() => askApi({ input, path }));

    if (error) {
      reportFailure("What a school just owed waits for the next check", { error, key: path });
    }
  });
}

/** `at`: when it's due, for what its sender may still take back. */
export function startSendingMessages(at?: Date): void {
  startDueWork("school-messages", { at: at?.toISOString() });
}

export function startTellingHelpers(): void {
  startDueWork("school-asks");
}

/** One that doesn't start is taken by the night's sweep, or when they ask again. */
export function startDraftingComments(): void {
  startDueWork("school-drafts");
}

/** The topics show their own words until this is done. */
export function startNamingTopics(): void {
  startDueWork("school-topics");
}

/** A test many classes take was given, moved or put right, so every class's copy has to match it. */
export function startFollowingRounds(): void {
  startDueWork("school-rounds");
}

/** The lessons a class needs next, which its teacher may be waiting for on the page. */
export function startWritingLessons(): void {
  startDueWork("school-content");
}

export function startFirstRead(): void {
  startDueWork("school-writing");
}
