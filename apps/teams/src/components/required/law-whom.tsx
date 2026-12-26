import { LawLeavesOut } from "@/components/laws/law-leaves-out";
import { readWords } from "@/lib/read-words";
import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import { useAppLocale } from "@zoonk/learn/_utils/locale";

/** Before what it asks, whom it's for and whom it leaves out, since only the company knows if that's them. */
export function LawWhom({
  card,
  textIds,
  whom,
}: {
  card: LawCard;
  textIds: readonly string[];
  /** For the company's place alone. */
  whom: LawCard["name"];
}) {
  const locale = useAppLocale();

  return (
    <div className="flex max-w-prose flex-col gap-5">
      <p>{readWords(whom, locale)}</p>
      <LawLeavesOut card={card} textIds={textIds} />
    </div>
  );
}
