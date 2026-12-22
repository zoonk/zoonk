"use client";

import { type DocumentSummary } from "@zoonk/core/brands/documents/list-brand-documents";
import { Callout } from "@zoonk/learn/_components/callout";
import { Spinner } from "@zoonk/ui/components/spinner";
import { TriangleAlertIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { FactList } from "../fact-list";
import { useDocumentUses, usePageCount } from "./document-words";

type Problem = NonNullable<DocumentSummary["problem"]>;

/** Why the last reading brought nothing, and what gets the words in anyway. */
export function DocumentProblem({
  document,
  problem,
}: {
  document: DocumentSummary;
  problem: Problem;
}) {
  const t = useExtracted();

  const words: Record<Problem, string> = {
    blocked: t("This site doesn’t let us read it. Add its pages as a file."),
    empty: t("There’s no text here we can read."),
    notFound: t("We can’t open this. Check that it’s still there and public."),
    pagesUnread: t("We couldn’t read every page. Send a clearer copy."),
    tooBig: t("This is too big to read whole. Add one of its folders."),
    unsupported: t("We can’t read this kind of file. Send it as a PDF."),
  };

  const keptFile: Partial<Record<Problem, string>> = {
    empty: t("The new file has no text we can read, so this one stays."),
    notFound: t("The new file didn’t arrive, so this one stays. Send it again."),
    pagesUnread: t(
      "We couldn’t read every page of the new file, so this one stays. Send a clearer copy.",
    ),
    unsupported: t("We can’t read the new file, so this one stays. Send it as a PDF."),
  };

  const isKept = document.origin === "upload" && document.readAt !== null;

  return (
    <Callout className="[&>svg]:text-warning text-foreground">
      <TriangleAlertIcon aria-hidden="true" />
      <p>{(isKept && keptFile[problem]) || words[problem]}</p>
    </Callout>
  );
}

export function DocumentFacts({
  document,
  lessons,
}: {
  document: DocumentSummary;
  lessons: number;
}) {
  const t = useExtracted();
  const format = useFormatter();
  const use = useDocumentUses().find(({ value }) => value === document.use);
  const count = usePageCount(document);

  const facts = [
    use && { name: t("For"), value: use.label },
    (count || document.reading) && {
      name: t("Length"),
      value: (
        <span className="flex items-center gap-2">
          {count ?? t("Reading")}
          {document.reading && <Spinner aria-label={t("Reading")} className="size-3.5" />}
        </span>
      ),
    },
    document.readAt && {
      name: t("Last read"),
      value: format.dateTime(new Date(document.readAt), { dateStyle: "medium" }),
    },
    lessons > 0 && { name: t("Lessons"), value: format.number(lessons) },
  ].filter((fact) => typeof fact === "object" && fact !== null);

  return <FactList facts={facts} />;
}
