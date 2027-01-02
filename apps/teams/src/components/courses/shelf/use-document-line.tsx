"use client";

import { Spinner } from "@zoonk/ui/components/spinner";
import { useExtracted } from "next-intl";
import { type Documents } from "./list-shelf";

/** The one thing said under a document: its pages, or why it can't be read. */
export function useDocumentLine({ isReading, pages, problem, unreadPages }: Documents[number]) {
  const t = useExtracted();

  if (isReading) {
    return (
      <span className="flex items-center gap-1.5">
        <Spinner aria-hidden="true" />
        {t("Being read")}
      </span>
    );
  }

  if (problem === "pagesUnread" && unreadPages.length > 0) {
    return t({
      description:
        "Under a file with pages nobody can read, such as a blurry scan. {pages} lists their numbers.",
      message: "Can’t read {count, plural, one {page {pages}} other {pages {pages}}}",
      values: { count: unreadPages.length, pages: unreadPages.join(", ") },
    });
  }

  if (problem) {
    return problem === "empty" ? t("There are no words in it to read") : t("Couldn’t be read");
  }

  return pages === null
    ? null
    : t("{count, plural, one {# page} other {# pages}}", { count: pages });
}
