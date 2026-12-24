import { getDocumentFilePath, getDocumentPath } from "@/lib/training-paths";
import { type seeDocumentPage } from "@zoonk/core/teams/documents/see-document-page";
import { Surface } from "@zoonk/learn/_components/surface";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { ChevronLeftIcon, ChevronRightIcon, ExternalLinkIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { RuleMark } from "./rule-mark";

type SeenPage = z.output<typeof seeDocumentPage.output>;
type OfDocument = { company: string; documentId: string };

/** The page's words with the rule marked. A file breaks its lines anywhere, so any space matches any other. */
function PageText({ rule, text }: { rule: string | null; text: string }) {
  const words = rule?.trim().split(/\s+/u).filter(Boolean) ?? [];

  const found =
    words.length > 0
      ? new RegExp(words.map((word) => RegExp.escape(word)).join(String.raw`\s+`), "u").exec(text)
      : null;

  return (
    <Surface className="p-4 text-base leading-7 wrap-break-word whitespace-pre-line sm:p-6">
      {found ? (
        <>
          {text.slice(0, found.index)}
          <RuleMark>{found[0]}</RuleMark>
          {text.slice(found.index + found[0].length)}
        </>
      ) : (
        text
      )}
    </Surface>
  );
}

function Pages({
  company,
  documentId,
  number,
  seen: { next, pages, previous },
}: OfDocument & { number: number; seen: SeenPage }) {
  const t = useExtracted();
  const look = buttonVariants({ size: "icon", variant: "outline" });

  return (
    <nav aria-label={t("Pages")} className="flex items-center gap-3">
      {previous !== null && (
        <LearnLink
          aria-label={t("Previous page")}
          className={look}
          href={getDocumentPath({ company, documentId, page: previous })}
        >
          <ChevronLeftIcon aria-hidden="true" className="rtl:rotate-180" />
        </LearnLink>
      )}
      <span className="text-muted-foreground font-mono text-xs tabular-nums">
        {t({
          description: "Which page of a document is open, of how many: page 4 of 12.",
          message: "page {page} of {pages}",
          values: { page: String(number), pages: String(pages) },
        })}
      </span>
      {next !== null && (
        <LearnLink
          aria-label={t("Next page")}
          className={look}
          href={getDocumentPath({ company, documentId, page: next })}
        >
          <ChevronRightIcon aria-hidden="true" className="rtl:rotate-180" />
        </LearnLink>
      )}
    </nav>
  );
}

/** One page of a document as we read it, which is what a course is checked against. */
export function DocumentPage({ company, documentId, seen }: OfDocument & { seen: SeenPage }) {
  const t = useExtracted();
  const { page, pages, rule, title } = seen;

  if (!page) {
    return <p className="text-muted-foreground text-sm">{t("There are no words in it to read")}</p>;
  }

  const { number, text, title: name, url } = page;

  return (
    <>
      {pages > 1 && <Pages company={company} documentId={documentId} number={number} seen={seen} />}
      {url && (
        <a
          className="hover:text-foreground text-muted-foreground w-fit text-sm underline underline-offset-4"
          href={url}
          rel="noreferrer"
          target="_blank"
        >
          {name === title ? url : name}
          <ExternalLinkIcon aria-hidden="true" className="ms-1.5 inline size-3.5" />
        </a>
      )}
      <PageText rule={rule} text={text} />
    </>
  );
}

/** The file itself, at the same page where whatever opens it can. */
export function OpenFile({ company, documentId, page }: OfDocument & { page: number }) {
  const t = useExtracted();

  return (
    <a
      className={buttonVariants({ size: "bar", variant: "outline" })}
      href={`${getDocumentFilePath({ company, documentId })}#page=${page}`}
      rel="noreferrer"
      target="_blank"
    >
      {t({
        description: "A button. Opens a document as somebody sent it.",
        message: "Open the file",
      })}
    </a>
  );
}
