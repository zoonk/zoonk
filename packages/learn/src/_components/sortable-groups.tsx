"use client";

import { useIsMounted } from "@zoonk/ui/hooks/use-is-mounted";
import { createOnDemand } from "@zoonk/ui/lib/on-demand";
import { cn } from "@zoonk/ui/lib/utils";
import { Fragment } from "react";
import { type SortableItem, SortableRows, useKeptRow } from "./sortable-list";

export type SortableGroup = { id: string; items: readonly SortableItem[]; label: string };

/** Where someone put a row: `index` is its place among the group's other rows. */
export type SortableMove = { groupId: string; id: string; index: number };

export type SortableGroupsProps = {
  groups: readonly SortableGroup[];
  onMove: (move: SortableMove) => void;
  /** Draws a group around its rows, such as under its name. */
  renderGroup: (group: SortableGroup, rows: React.ReactNode) => React.ReactNode;
  renderItem: (item: SortableItem, place: { groupId: string; index: number }) => React.ReactNode;
};

const groupsDrag = createOnDemand(() => import("./sortable-groups-drag"));

/** One group's rows. With none it's still there, as the place a row can go. */
export function SortableGroupRows({
  group,
  isOver = false,
  ref,
  renderItem,
  wrap,
}: Pick<SortableGroupsProps, "renderItem"> & {
  group: SortableGroup;
  /** A row is held over it. */
  isOver?: boolean;
  ref?: React.RefCallback<HTMLElement>;
  wrap?: React.ComponentProps<typeof SortableRows>["wrap"];
}) {
  const { id: groupId, items, label } = group;

  return items.length === 0 ? (
    <div
      className={cn(
        "border-input h-14 rounded-xl border border-dashed transition-colors",
        isOver && "bg-muted",
      )}
      data-slot="sortable-group-empty"
      ref={ref}
    />
  ) : (
    <SortableRows
      items={items}
      label={label}
      renderItem={(item, index) => renderItem(item, { groupId, index })}
      variant="rows"
      wrap={wrap}
    />
  );
}

/** Lists whose rows move within one and from one to another, each row by the `SortableGrip` it holds. */
export function SortableGroups({
  className,
  ...props
}: SortableGroupsProps & { className?: string }) {
  const DraggableGroups = groupsDrag.useModule({ enabled: useIsMounted() })?.DraggableGroups;
  const keepRow = useKeptRow();
  const { groups, renderGroup, renderItem } = props;

  return (
    <div className={className} key={DraggableGroups ? "drag" : "still"} ref={keepRow}>
      {DraggableGroups ? (
        <DraggableGroups {...props} />
      ) : (
        groups.map((group) => (
          <Fragment key={group.id}>
            {renderGroup(group, <SortableGroupRows group={group} renderItem={renderItem} />)}
          </Fragment>
        ))
      )}
    </div>
  );
}
