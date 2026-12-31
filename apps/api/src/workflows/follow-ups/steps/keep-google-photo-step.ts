import { type OwedFollowUp } from "@zoonk/core/follow-ups/follow-up-contract";
import { keepGooglePhoto } from "@zoonk/core/people/pictures/keep-google-photo";
import { getHashedUuid } from "@zoonk/utils/hashed-uuid";

/** One picture to check. Throws while Google or our store doesn't answer, so the photo stays owed. */
export async function keepGooglePhotoStep({
  id,
  revision,
  userId,
}: Pick<OwedFollowUp, "id" | "revision" | "userId">): Promise<void> {
  "use step";

  await keepGooglePhoto({ askId: getHashedUuid(`google-photo:${id}:${revision}`), userId });
}
