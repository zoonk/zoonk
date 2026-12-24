import "server-only";
import { SCHOOLS_URL } from "@zoonk/utils/url";

/** Where the schools app is, for whatever runs somewhere else: Admin, or the API. */
export function getSchoolsApp(): string {
  return process.env.SCHOOLS_APP_URL ?? SCHOOLS_URL;
}
