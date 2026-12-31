import { cn } from "@zoonk/ui/lib/utils";
import { Suspense } from "react";
import { ListAloneMark } from "./list-alone-mark";

/**
 * A list that stays mounted while what's picked from it opens beside it, or in its place with no room for both.
 * Before anything is picked, what has no room beside the list isn't drawn, and after it the list isn't
 * (`peer-data-list-alone`).
 */
export function ListDetailSplit({
  children,
  classes,
  list,
}: {
  /** The open detail, or the one that opens by itself before anything is picked. */
  children: React.ReactNode;
  /** The caller's, since its app is the only one whose pages should wait for them. */
  classes: Readonly<Record<"detail" | "grid" | "list", string>>;
  list: React.ReactNode;
}) {
  return (
    <div className={cn("contents", classes.grid)}>
      {/* An address with a part nobody can list ahead is always a picked detail's, so nothing stands in. */}
      <Suspense fallback={null}>
        <ListAloneMark />
      </Suspense>

      <div className={classes.list}>{list}</div>

      <div className={classes.detail} data-slot="settings-detail">
        {children}
      </div>
    </div>
  );
}
