"use client";

import { type TeamTopic } from "@zoonk/core/brands/academy/team-topics";
import {
  LIST_ROW_CLASS,
  ListRowContent,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { SortableGrip, SortableList } from "@zoonk/learn/_components/sortable-list";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { cn } from "@zoonk/ui/lib/utils";
import { PencilIcon, Trash2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { ChangeMenu, MoveItems } from "../courses/change-menu";
import { listMoves } from "./list-moves";

/** What someone picks from over a long page, in its order, each with how many lessons are on it. */
export function TopicRows({
  countOn,
  label,
  language,
  onMove,
  onRemove,
  onRename,
  topics,
}: {
  countOn: (topicId: string) => number;
  label: string;
  language: string;
  onMove: (ids: readonly string[]) => void;
  onRemove: (id: string) => void;
  onRename: (id: string) => void;
  topics: readonly TeamTopic[];
}) {
  const t = useExtracted();
  const ids = topics.map(({ id }) => id);

  return (
    <SortableList
      items={topics.map(({ elsewhere, id, name }) => ({ id, label: name ?? elsewhere ?? "" }))}
      label={label}
      onReorder={onMove}
      renderItem={({ id, label: title }, index) => (
        <div className="flex items-center gap-1.5">
          <SortableGrip label={t("Move “{title}”", { title })} />
          <div className={cn(LIST_ROW_CLASS, "min-w-0 flex-1")}>
            <ListRowContent>
              <ListRowTitle
                className={cn(!topics[index]?.name && "text-muted-foreground")}
                lang={topics[index]?.name ? language : undefined}
              >
                {title}
              </ListRowTitle>
            </ListRowContent>
            <ListRowTrailing>{countOn(id)}</ListRowTrailing>
          </div>
          <ChangeMenu label={t("Change “{title}”", { title })}>
            <DropdownMenuItem aria-haspopup="dialog" onClick={() => onRename(id)}>
              <PencilIcon aria-hidden="true" />
              {t("Rename")}
            </DropdownMenuItem>
            <MoveItems {...listMoves({ ids, index, onMove })} />
            <DropdownMenuItem onClick={() => onRemove(id)}>
              <Trash2Icon aria-hidden="true" />
              {t({
                description: "[company-content] Takes something off a company's page.",
                id: "removeCompanyContent",
                message: "Remove",
              })}
            </DropdownMenuItem>
          </ChangeMenu>
        </div>
      )}
      variant="rows"
    />
  );
}
