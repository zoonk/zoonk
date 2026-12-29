import { deliverPageNotice } from "@zoonk/core/people/publish/page-notice";

/** Throws until every app heard it, so its row stays owed. */
export async function expirePersonPageStep(
  input: Parameters<typeof deliverPageNotice>[0],
): Promise<void> {
  "use step";

  await deliverPageNotice(input);
}
