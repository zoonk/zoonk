import { type PeopleKind } from "./people-list";

export function getPeoplePath({
  kind,
  query = "",
  skip = 0,
}: {
  kind: PeopleKind;
  query?: string;
  skip?: number;
}) {
  const params = new URLSearchParams({
    ...(kind !== "students" && { show: kind }),
    ...(query && { find: query }),
    ...(skip > 0 && { skip: String(skip) }),
  }).toString();

  return params ? (`/people?${params}` as const) : ("/people" as const);
}
