import { type PublishAnswer } from "@zoonk/core/brands/changes/publish-answer";

/** What came from one press, or one change of it, to take back. */
export type UndoTarget = { batchId: string } | { fixId: string };

/** Server Actions of the app that shows the changes, each checking who asks. */
export type ChangeActions = {
  /** Asks again whether an edit's new pictures or audio are ready, and publishes it once they are. */
  finish: (batchId: string) => Promise<PublishAnswer>;
  /** The same press sent twice, with one `requestKey`, takes it back once. */
  undo: (target: UndoTarget & { requestKey: string }) => Promise<PublishAnswer>;
};
