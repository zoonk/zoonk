import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import { listSources } from "@zoonk/core/requirements/rules";
import { Disclosure } from "@zoonk/ui/components/disclosure";
import { useExtracted } from "next-intl";

/** The words of each article we stand on, for whoever wants to check us without opening the whole law. */
export function LawQuotes({ card, texts: only }: { card: LawCard; texts?: readonly string[] }) {
  const t = useExtracted();
  const cited = new Set(listSources(card).map(({ article, text }) => `${text}:${article}`));

  const texts = card.texts.flatMap(({ articles = {}, id, name, url }) => {
    const quotes = Object.entries(articles).filter(([article]) => cited.has(`${id}:${article}`));
    return quotes.length > 0 && (!only || only.includes(id)) ? [{ id, name, quotes, url }] : [];
  });

  return (
    texts.length > 0 && (
      <Disclosure
        summary={t({
          description:
            "Opens the exact words of a law's articles that what we say of it stands on.",
          message: "In the law’s own words",
        })}
      >
        <div className="flex flex-col gap-6 text-sm">
          {texts.map(({ id, name, quotes, url }) => (
            <section className="flex flex-col gap-3" key={id}>
              <a
                className="soft-link -my-3 py-3 font-medium sm:-my-2 sm:py-2"
                href={url}
                rel="noreferrer"
                target="_blank"
              >
                {name}
              </a>
              {quotes.map(([article, words]) => (
                <figure className="flex flex-col gap-1" key={article}>
                  <figcaption className="text-muted-foreground font-mono text-xs">
                    {article}
                  </figcaption>
                  <blockquote className="border-border border-s-2 ps-3">{words}</blockquote>
                </figure>
              ))}
            </section>
          ))}
        </div>
      </Disclosure>
    )
  );
}
