import { type PersonSummary } from "../public/contract";
import { findNow } from "./experience";
import { type PageRows } from "./page-rows";
import { isUploadedPicture } from "./uploaded-picture";

/** Someone in a row or at the top of their page, from rows that hold only what they show. */
export function toPersonSummary({
  id,
  image,
  isSubscriber,
  name,
  profile,
  profileRoles,
  username,
}: Pick<PageRows, "id" | "image" | "name" | "profileRoles"> & {
  isSubscriber: boolean;
  profile: Pick<NonNullable<PageRows["profile"]>, "line" | "showsPhoto">;
  username: string;
}): PersonSummary {
  return {
    isVerified: isSubscriber,
    line: profile.line,
    name,
    now: findNow(profileRoles),
    photoUrl: profile.showsPhoto && isUploadedPicture(image, id) ? image : null,
    username,
  };
}
