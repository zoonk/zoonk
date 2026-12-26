"use client";

import { SearchBox } from "@/components/app/search-box";
import { useExtracted } from "next-intl";
import { type PeopleKind } from "./people-list";
import { getPeoplePath } from "./people-path";

/** Any name, a parent's name or a number. */
export function PeopleSearch({ kind, query }: { kind: PeopleKind; query: string }) {
  const t = useExtracted();

  return (
    <SearchBox
      getPath={(typed) => getPeoplePath({ kind, query: typed })}
      label={t("Search by name, family or number")}
      placeholder={t("Name or number")}
      query={query}
    />
  );
}
