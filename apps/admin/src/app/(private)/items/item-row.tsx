import { AdminNameCell } from "@/components/admin-name-cell";
import { AdminTableCount } from "@/components/admin-table-columns";
import { AdminTableRow } from "@/components/admin-table-row";
import { type ItemAnswerStats, getItemAccuracy } from "@/data/items/get-item-answer-stats";
import { type ListedItem } from "@/data/items/list-items";
import { examName } from "@/lib/exam-name";
import { formatPercent } from "@/lib/format";
import { ITEM_FORMAT_LABELS, getItemLabel } from "@/lib/item-label";
import { languageName } from "@/lib/language-filter";
import { TableCell } from "@zoonk/ui/components/table";
import { FACT_SEPARATOR } from "@zoonk/utils/facts";

export function ItemRow({ answerStats, item }: { answerStats: ItemAnswerStats; item: ListedItem }) {
  return (
    <AdminTableRow>
      <AdminNameCell
        href={`/items/${item.id}`}
        note={[languageName(item.language), item.examBlueprint && examName(item.examBlueprint)]
          .filter(Boolean)
          .join(FACT_SEPARATOR)}
        title={getItemLabel(item)}
      />
      <TableCell className="whitespace-normal">
        <span className="line-clamp-2">{item.skill.name}</span>
      </TableCell>
      <TableCell>{ITEM_FORMAT_LABELS[item.format]}</TableCell>
      <AdminTableCount count={answerStats.attempts} one="answer" />
      {answerStats.attempts > 0 ? (
        <TableCell numeric>{formatPercent(getItemAccuracy(answerStats))}</TableCell>
      ) : (
        <TableCell>—</TableCell>
      )}
    </AdminTableRow>
  );
}
