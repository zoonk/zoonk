import { type LibraryItem } from "@zoonk/core/schools/library/shared-items";
import { ItemText } from "@zoonk/learn/questions/item-text";
import { ExternalLinkIcon } from "lucide-react";
import { ItemCode } from "./item-code";

/**
 * What the official curriculum says, word for word where we may show it. Everywhere else, our own title is
 * the page's and this is the way to the publisher's page.
 */
export function OfficialText({ item }: { item: LibraryItem }) {
  const { code, credit, framework, heading, language, link, text, title } = item;

  return (
    <blockquote className="border-foreground/15 flex max-w-[62ch] flex-col gap-2 border-s-2 ps-4">
      {code ? (
        <ItemCode>{code}</ItemCode>
      ) : (
        heading && <span className="text-muted-foreground text-xs">{heading}</span>
      )}
      {text && text !== title && (
        <ItemText className="text-base leading-7" locale={language} text={text} />
      )}
      {link && (
        <a
          className="text-muted-foreground hover:text-foreground hit-area focus-visible:ring-ring/50 relative flex w-fit items-center gap-1.5 rounded-sm text-xs outline-none focus-visible:ring-[3px]"
          href={link}
          rel="noreferrer"
          target="_blank"
          title={credit ?? undefined}
        >
          <ExternalLinkIcon aria-hidden="true" className="size-3.5" />
          {framework}
        </a>
      )}
    </blockquote>
  );
}
