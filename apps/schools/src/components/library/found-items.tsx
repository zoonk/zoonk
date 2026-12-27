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

/** What a row of an official code shows, with what's said of it at its end. */
export function TopicBody({
  children,
  item: { code, title },
}: {
  children: React.ReactNode;
  item: Pick<FoundItem, "code" | "title">;
}) {
  return (
    <ListRowBody>
      <ListRowContent>
        {code && <ItemCode>{code}</ItemCode>}
        <ListRowTitle className="line-clamp-2">
          <ItemLine text={title} />
        </ListRowTitle>
      </ListRowContent>
      <ListRowTrailing className="font-sans">{children}</ListRowTrailing>
    </ListRowBody>
  );
}

/** The same, opening something about it. */
export function TopicRow({
  children,
  href,
  item,
}: {
  children: React.ReactNode;
  href: React.ComponentProps<typeof ListRowLink>["href"];
  item: Pick<FoundItem, "code" | "title">;
}) {
  return (
    <li>
      <ListRowLink href={href}>
        <TopicBody item={item}>{children}</TopicBody>
      </ListRowLink>
    </li>
  );
}

function FoundRow({ gradeName, item }: { gradeName: string | undefined; item: FoundItem }) {
  const t = useExtracted();

  return (
    <TopicRow href={getItemPath({ itemId: item.id })} item={item}>
      {gradeName}
      {!item.isWritten && (
        <span>
          {t({
            description: "Nobody has written the class for this official code yet.",
            message: "Not written yet",
          })}
        </span>
      )}
    </TopicRow>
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
