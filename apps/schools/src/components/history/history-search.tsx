"use client";

import { SearchBox } from "@/components/app/search-box";
import { type HistoryKind } from "@zoonk/core/schools/history/see-history";
import { useExtracted } from "next-intl";
import { getHistoryPath } from "./history-path";

/** Whoever did it, or whom it's about. */
export function HistorySearch({ kind, name }: { kind: HistoryKind | null; name: string }) {
  const t = useExtracted();

  return (
    <SearchBox
      getPath={(typed) => getHistoryPath({ kind, name: typed })}
      label={t("Search by who did it or whom it’s about")}
      placeholder={t({
        description: "[profile-or-buddy-name] What a person, a class or a role is called.",
        message: "Name",
      })}
      query={name}
    />
  );
}
