/** One school of a town, as the town's office sees it, by a test it gave or by every day. */
export function getTownSchoolPath(schoolId: string, source?: string) {
  return `/schools/${schoolId}${source ? (`?show=${source}` as const) : ""}` as const;
}
