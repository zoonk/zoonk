import { getItemPath } from "@/lib/school-paths";
import { type FoundItem } from "@zoonk/core/schools/library/find-in-library";
import {
  ListGroup,
  ListRowBody,
  ListRowContent,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { ItemLine } from "@zoonk/learn/questions/item-text";
import { useExtracted } from "next-intl";
import { ItemCode } from "./item-code";
import { ListCredits } from "./official-text";

function FoundRow({ gradeName, item }: { gradeName: string | undefined; item: FoundItem }) {
  const t = useExtracted();

  return (
    <li>
      <ListRowLink href={getItemPath({ itemId: item.id })}>
        <ListRowBody>
          <ListRowContent>
            {item.code && <ItemCode>{item.code}</ItemCode>}
            <ListRowTitle className="line-clamp-2">
              <ItemLine text={item.title} />
            </ListRowTitle>
          </ListRowContent>
          <ListRowTrailing className="font-sans">
            {gradeName}
            {!item.isWritten && (
              <span>
                {t({
                  description: "Nobody has written the class for this official code yet.",
                  message: "Not written yet",
                })}
              </span>
            )}
          </ListRowTrailing>
        </ListRowBody>
      </ListRowLink>
    </li>
  );
}

/** What was typed, already matched. One nobody has written yet says so. */
export function FoundItems({
  gradeNames,
  items,
}: {
  /** By grade key, for results of more than one. */
  gradeNames: Record<string, string>;
  items: readonly FoundItem[];
}) {
  const t = useExtracted();

  if (items.length === 0) {
    return (
      <p className="text-muted-foreground text-sm" role="status">
        {t("Nothing found. Try other words.")}
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <ListGroup as="ul">
        {items.map((item) => (
          <FoundRow
            gradeName={item.gradeKey ? gradeNames[item.gradeKey] : undefined}
            item={item}
            key={item.id}
          />
        ))}
      </ListGroup>
      <ListCredits items={items} />
    </div>
  );
}
