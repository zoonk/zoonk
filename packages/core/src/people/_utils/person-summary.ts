import { type PersonSummary } from "../public/contract";
import { findNow } from "./experience";
import { type PageRows } from "./page-rows";
import { isUploadedPicture } from "./uploaded-picture";

/** Someone in a row or at the top of their page, from rows that hold only what they show. */
export function toPersonSummary({
  image,
  name,
  profile,
  profileRoles,
  username,
}: Pick<PageRows, "image" | "name" | "profileRoles"> & {
  profile: Pick<NonNullable<PageRows["profile"]>, "line" | "showsPhoto">;
  username: string;
}): PersonSummary {
  return {
    line: profile.line,
    name,
    now: findNow(profileRoles),
    photoUrl: profile.showsPhoto && isUploadedPicture(image) ? image : null,
    username,
  };
}
