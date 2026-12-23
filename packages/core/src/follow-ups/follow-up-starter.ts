import "server-only";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning, reportFailure } from "@zoonk/utils/logger";
import { askApi } from "./ask-api";

type FollowUpStarter = (userId: string) => Promise<unknown>;

declare global {
  /** Next.js bundles instrumentation and routes separately, so a module variable set in `register()` isn't the one routes read. */
  var zoonkFollowUpStarter: FollowUpStarter | undefined;
}

/** For the API, which starts its own writes' follow-ups without a request to itself. */
export function registerFollowUpStarter(starter: FollowUpStarter): void {
  globalThis.zoonkFollowUpStarter = starter;
}

async function askApiToStartFollowUps(
  input: { userId: string } | { chapterId: string } | { mindMapId: string },
): Promise<void> {
  if (!process.env.APP_FOLLOW_UP_SECRET) {
    reportFailure("APP_FOLLOW_UP_SECRET is missing, so follow-ups wait for the daily sweep");
    return;
  }

  const { error } = await safeAsync(() => askApi({ input, path: "follow-ups" }));

  if (error) {
    logWarning("Could not start owed work.", error);
  }
}

/** A failed start leaves the rows for the learner's next write or the daily sweep. */
export async function startFollowUps(userId: string): Promise<void> {
  const starter = globalThis.zoonkFollowUpStarter;

  if (!starter) {
    await askApiToStartFollowUps({ userId });
    return;
  }

  const { error } = await safeAsync(() => starter(userId));

  if (error) {
    logWarning("Could not start owed work.", error);
  }
}

/** A chapter's map or a standalone map whose fixed outline owes a new picture. */
export async function startMindMapRedraw(
  map: { chapterId: string } | { mindMapId: string },
): Promise<void> {
  await askApiToStartFollowUps(map);
}
