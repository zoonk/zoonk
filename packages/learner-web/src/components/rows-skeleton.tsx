import { ListGroup, ListRow, ListRowContent } from "@zoonk/learn/_components/list-group";
import { Skeleton } from "@zoonk/ui/components/skeleton";

const ROWS = ["w-52", "w-40", "w-60", "w-44", "w-56"];

/** Rows on their way; `lead` keeps the room of a person's picture. */
export function RowsSkeleton({ lead = false }: { lead?: boolean }) {
  return (
    <ListGroup aria-hidden="true">
      {ROWS.map((width) => (
        <ListRow className="items-center" key={width}>
          {lead && <Skeleton className="size-8 shrink-0 rounded-full" />}
          <ListRowContent>
            <Skeleton className={`${width} h-3.5 max-w-full rounded-sm`} />
          </ListRowContent>
          <Skeleton className="h-3 w-10 shrink-0 rounded-sm" />
        </ListRow>
      ))}
    </ListGroup>
  );
}
