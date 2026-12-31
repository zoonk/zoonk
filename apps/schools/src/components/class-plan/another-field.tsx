"use client";

import { getAnotherTopicPath } from "@/lib/library-paths";
import { LibrarySearch } from "../library/library-search";

/** The library's field for one class and one of its times, which stay in the address with the words. */
export function AnotherField({
  at,
  ...search
}: { at: Parameters<typeof getAnotherTopicPath>[0] } & Omit<
  React.ComponentProps<typeof LibrarySearch>,
  "getPath"
>) {
  return <LibrarySearch getPath={(find) => getAnotherTopicPath({ ...at, find })} {...search} />;
}
