import { cn } from "@zoonk/ui/lib/utils";
import { COURSE_GRID_CLASS } from "@zoonk/ui/patterns/company-page/company-page";
import { shareRows } from "./card-rows";
import "./lesson-cards.css";

/** Cards that fill each of their rows on a computer, however few there are. */
export function CardGrid<Card extends { id: string }>({
  cards,
  children,
}: {
  cards: readonly Card[];
  /** Draws one, told how many share its row. */
  children: (card: Card, inRow: number) => React.ReactNode;
}) {
  const shares = shareRows(cards.length);

  return (
    <ul className={cn(COURSE_GRID_CLASS, "card-grid")}>
      {cards.map((card, index) => {
        const inRow = shares[index] ?? 1;

        return (
          <li className={cn(inRow === 1 && "sm:col-span-2")} data-in-row={inRow} key={card.id}>
            {children(card, inRow)}
          </li>
        );
      })}
    </ul>
  );
}
