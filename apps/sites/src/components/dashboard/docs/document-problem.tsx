"use client";

import { type DocumentSummary } from "@zoonk/core/brands/documents/list-brand-documents";
import { skipUnreadPagesAction } from "@zoonk/dashboard/documents/document-actions";
import { Callout } from "@zoonk/learn/_components/callout";
import { Button } from "@zoonk/ui/components/button";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { TriangleAlertIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { useTransition } from "react";

type Problem = NonNullable<DocumentSummary["problem"]>;

/** Past this the scan is poor as a whole, and a list of numbers finds nothing faster. */
const MAX_LISTED_PAGES = 10;

function usePageList(pages: number[]): string {
  const format = useFormatter();

  return format.list(
    pages.map((page) => format.number(page)),
    { type: "conjunction" },
  );
}

function useUnreadWords({ isKept, pages }: { isKept: boolean; pages: number[] }): string {
  const t = useExtracted();
  const listed = usePageList(pages);
  const count = pages.length;

  if (count === 0) {
    return isKept
      ? t("We couldn’t read the new file, so this one stays. Try again, or send a clearer copy.")
      : t("We couldn’t read this file. Try again, or send a clearer copy.");
  }

  if (count > MAX_LISTED_PAGES) {
    return isKept
      ? t(
          "We couldn’t read {count, number} pages of the new file, so this one stays. Send a clearer copy.",
          { count },
        )
      : t(
          "We couldn’t read {count, number} pages, so this file isn’t used yet. Send a clearer copy.",
          { count },
        );
  }

  return isKept
    ? t(
        "{count, plural, one {We couldn’t read page {listed} of the new file, so this one stays. Send a clearer copy.} other {We couldn’t read pages {listed} of the new file, so this one stays. Send a clearer copy.}}",
        { count, listed },
      )
    : t(
        "{count, plural, one {We couldn’t read page {listed}, so this file isn’t used yet. Send a clearer copy.} other {We couldn’t read pages {listed}, so this file isn’t used yet. Send a clearer copy.}}",
        { count, listed },
      );
}

function SkipUnreadPages({ document, isKept }: { document: DocumentSummary; isKept: boolean }) {
  const t = useExtracted();
  const listed = usePageList(document.unreadPages);
  const [pending, startTransition] = useTransition();
  const count = document.unreadPages.length;

  function skip() {
    startTransition(async () => {
      const { data } = await safeAsync(() => skipUnreadPagesAction(document.id));

      if (data?.status !== "started") {
        showErrorToast(t("That didn’t go through. Try again."));
      }
    });
  }

  function getLabel() {
    if (count > MAX_LISTED_PAGES) {
      return isKept ? t("Use the new file without them") : t("Use it without them");
    }

    return isKept
      ? t(
          "{count, plural, one {Use the new file without page {listed}} other {Use the new file without pages {listed}}}",
          { count, listed },
        )
      : t(
          "{count, plural, one {Use it without page {listed}} other {Use it without pages {listed}}}",
          { count, listed },
        );
  }

  return (
    <Button busy={pending} onClick={skip} variant="outline">
      {getLabel()}
    </Button>
  );
}

/** Why the last reading brought nothing, and what gets the words in anyway. */
export function DocumentProblem({
  canEdit,
  document,
  problem,
}: {
  canEdit: boolean;
  document: DocumentSummary;
  problem: Problem;
}) {
  const t = useExtracted();
  const isKept = document.origin === "upload" && document.readAt !== null;
  const unread = useUnreadWords({ isKept, pages: document.unreadPages });

  const words: Record<Problem, string> = {
    blocked: t("This site doesn’t let us read it. Add its pages as a file."),
    empty: isKept
      ? t("The new file has no text we can read, so this one stays.")
      : t("There’s no text here we can read."),
    notFound: isKept
      ? t("The new file didn’t arrive, so this one stays. Send it again.")
      : t("We can’t open this. Check that it’s still there and public."),
    pagesUnread: unread,
    tooBig: t("This is too big to read whole. Add one of its folders."),
    unsupported: isKept
      ? t("We can’t read the new file, so this one stays. Send it as a PDF.")
      : t("We can’t read this kind of file. Send it as a PDF."),
  };

  return (
    <Callout className="[&>svg]:text-warning text-foreground">
      <TriangleAlertIcon aria-hidden="true" />
      <div className="flex min-w-0 flex-col items-start gap-3">
        <p>{words[problem]}</p>
        {canEdit && document.unreadPages.length > 0 && (
          <SkipUnreadPages document={document} isKept={isKept} />
        )}
      </div>
    </Callout>
  );
}
