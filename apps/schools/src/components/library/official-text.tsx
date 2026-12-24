import { type Credit, type LibraryItem } from "@zoonk/core/schools/library/library-contract";
import { ItemText } from "@zoonk/learn/questions/item-text";
import { ExternalLinkIcon } from "lucide-react";
import { ItemCode } from "./item-code";

function Source({ item: { framework, link } }: { item: LibraryItem }) {
  return link ? (
    <a
      className="text-muted-foreground hover:text-foreground hit-area focus-visible:ring-ring/50 relative flex w-fit items-center gap-1.5 rounded-sm text-xs outline-none focus-visible:ring-[3px]"
      href={link}
      rel="noreferrer"
      target="_blank"
    >
      <ExternalLinkIcon aria-hidden="true" className="size-3.5" />
      {framework}
    </a>
  ) : (
    <p className="text-muted-foreground text-xs">{framework}</p>
  );
}

/**
 * What the official curriculum says, word for word where we may show it. Everywhere else, our own title is
 * the page's and this is the way to the publisher's page.
 */
export function OfficialText({ item }: { item: LibraryItem }) {
  const { code, heading, language, title } = item;
  const text = item.text === title ? null : item.text;

  if (!(code || heading || text)) {
    return <Source item={item} />;
  }

  return (
    <blockquote className="border-foreground/15 flex max-w-[62ch] flex-col gap-2 border-s-2 ps-4">
      {code ? (
        <ItemCode>{code}</ItemCode>
      ) : (
        heading && <span className="text-muted-foreground text-xs">{heading}</span>
      )}
      {text && <ItemText className="text-base leading-7" locale={language} text={text} />}
      <Source item={item} />
    </blockquote>
  );
}

function CreditLine({
  credit: { license, words },
  language,
}: {
  credit: Credit;
  language?: string;
}) {
  return (
    <p
      className="text-muted-foreground max-w-[62ch] text-xs leading-5 wrap-anywhere"
      lang={language}
    >
      {license ? (
        <a
          className="hover:text-foreground focus-visible:ring-ring/50 flex min-h-11 w-fit items-center rounded-sm outline-none focus-visible:ring-[3px]"
          href={license}
          rel="license noreferrer"
          target="_blank"
        >
          {words}
        </a>
      ) : (
        words
      )}
    </p>
  );
}

/** What its license asks for. It ends every page the official text is on. */
export function OfficialCredit({ item: { credit, language } }: { item: LibraryItem }) {
  return credit && <CreditLine credit={credit} language={language} />;
}

/** The same for a list that names items by their official words, each license once. */
export function ListCredits({ items }: { items: readonly { credit: Credit | null }[] }) {
  const credits = new Map(items.flatMap(({ credit }) => (credit ? [[credit.words, credit]] : [])));

  return (
    credits.size > 0 && (
      <div className="flex flex-col gap-2">
        {[...credits.values()].map((credit) => (
          <CreditLine credit={credit} key={credit.words} />
        ))}
      </div>
    )
  );
}
