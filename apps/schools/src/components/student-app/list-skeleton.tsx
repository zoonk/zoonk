import { ListGroup, ListRow, ListRowContent } from "@zoonk/learn/_components/list-group";
import { Skeleton } from "@zoonk/ui/components/skeleton";

const USUAL_ROWS = 5;

export function ListSkeleton({
  rows = USUAL_ROWS,
  trailing,
}: {
  rows?: number;
  trailing?: React.ReactNode;
}) {
  return (
    <ListGroup aria-hidden="true">
      {Array.from({ length: rows }, (_, index) => (
        <ListRow className="items-center" key={index}>
          <Skeleton className="size-4 shrink-0 rounded-sm" />
          <ListRowContent>
            <Skeleton className="h-3.5 w-40 max-w-full rounded-sm" />
          </ListRowContent>
          {trailing}
        </ListRow>
      ))}
    </ListGroup>
  );
}
