import { readWords } from "@/lib/read-words";
import { type listLeftOut, type listOrdered } from "@zoonk/core/requirements/law-views";
import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useExtracted } from "next-intl";
import { LawLeavesOut } from "./law-leaves-out";

/** On a law's public page: whom it leaves out, and whom a law does order it of when most aren't. */
export function LawWhomMore({
  card,
  leftOut,
  ordered,
}: {
  card: LawCard;
  leftOut: ReturnType<typeof listLeftOut>;
  ordered: ReturnType<typeof listOrdered>;
}) {
  const t = useExtracted();
  const locale = useAppLocale();

  return (
    <>
      {leftOut.length > 0 && (
        <>
          <p className="teams-law-yours">
            {t({
              description:
                "Over the companies and people a law on training doesn't ask anything of.",
              message: "Not for",
            })}
          </p>
          <LawLeavesOut card={card} leftOut={leftOut} />
        </>
      )}
      {ordered.length > 0 && (
        <>
          <p className="teams-law-yours">
            {t({
              description:
                "Over a list of the companies a law obliges, on a page about a training most companies aren't obliged to give.",
              message: "A law does order it for some",
            })}
          </p>
          <ul className="teams-law-asks">
            {ordered.map(({ words }) => (
              <li key={words.en}>{readWords(words, locale)}</li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
