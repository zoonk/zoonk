import { type WritingCost } from "@/components/courses/writing-price";
import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import { OtherLanguages } from "./other-languages";
import { PartRows } from "./part-rows";
import { type Requirement, usePartRows } from "./part-words";

/** What the company says of its own, which is drawn in two places on its page: `isOpen` is while some of it is missing. */
export function CompanyPart({
  card,
  company,
  cost = null,
  isOpen,
  required,
  runs,
}: {
  card: LawCard;
  company: string;
  cost?: WritingCost | null;
  isOpen: boolean;
  required: Requirement;
  runs: boolean;
}) {
  const { id, part, words } = required;
  const rows = usePartRows(card, required);

  return (
    runs &&
    rows.length > 0 &&
    rows.some(({ isMissing }) => isMissing) === isOpen && (
      <>
        <PartRows company={company} part={part} rows={rows} trainingId={id} />
        {words && <OtherLanguages company={company} cost={cost} gap={words} trainingId={id} />}
      </>
    )
  );
}
