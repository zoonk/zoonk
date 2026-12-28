import { deliverPageNotice } from "@zoonk/core/people/publish/page-notice";

/** Throws until every app heard it, so its row stays owed. */
export async function expirePersonPageStep(userId: string): Promise<void> {
  "use step";

  await deliverPageNotice(userId);
}
