"use client";

import { useExtracted } from "next-intl";
import { CategorizeGroupList } from "./categorize-group";
import { type Placements, misplacedItems } from "./categorize-placements";
import { CategorizeMoveRow, CategorizeResultRow } from "./categorize-row";

type Item = { groupId: string; id: string; text: string; why: string };
type Group = { id: string; label: string; rule: string };

export function CategorizeSorted({
  checkedPairs,
  compact,
  groups,
  items,
  onMove,
  placements,
  rowId,
  sortedRef,
}: {
  compact?: boolean;
  checkedPairs: Readonly<Record<string, string>> | null;
  groups: readonly Group[];
  items: readonly Item[];
  onMove: (itemId: string, groupId: string) => void;
  placements: Placements;
  rowId: (itemId: string) => string;
  sortedRef: React.Ref<HTMLDivElement>;
}) {
  const t = useExtracted();

  const misplaced = checkedPairs
    ? misplacedItems({ expected: checkedPairs, items, placements })
    : [];

  return (
    <>
      <p aria-live="polite" className="sr-only">
        {checkedPairs &&
          t("{right} of {total} in the right group", {
            right: String(items.length - misplaced.length),
            total: String(items.length),
          })}
      </p>

      <div className="flex flex-col gap-2.5 outline-none" ref={sortedRef} tabIndex={-1}>
        {groups.map((group) => {
          const cards = items.filter((item) => placements[item.id] === group.id);

          return (
            <CategorizeGroupList
              group={group}
              isChecked={checkedPairs !== null}
              isEmpty={cards.length === 0}
              key={group.id}
            >
              {cards.map((item) =>
                checkedPairs ? (
                  <CategorizeResultRow
                    compact={compact}
                    groups={groups}
                    isRight={checkedPairs[item.id] === group.id}
                    key={item.id}
                    rightGroupId={checkedPairs[item.id] ?? item.groupId}
                    text={item.text}
                  />
                ) : (
                  <CategorizeMoveRow
                    groupId={group.id}
                    groups={groups}
                    id={rowId(item.id)}
                    itemId={item.id}
                    key={item.id}
                    onMove={(groupId) => onMove(item.id, groupId)}
                    otherGroups={groups.filter((other) => other.id !== group.id)}
                    text={item.text}
                  />
                ),
              )}
            </CategorizeGroupList>
          );
        })}
      </div>
    </>
  );
}
