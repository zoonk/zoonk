"use client";

import {
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { RowPlus } from "@zoonk/ui/components/row-chevron";
import { MessagesSquareIcon } from "lucide-react";
import { addReadyAction } from "./situation-actions";
import { usePracticeAction } from "./use-practice-action";

export function ReadySituationRow({
  company,
  id,
  title,
}: {
  company: string;
  id: string;
  title: string;
}) {
  const add = usePracticeAction();

  return (
    <ListRowButton
      aria-busy={add.isBusy || undefined}
      chevron={false}
      disabled={add.isBusy}
      onClick={() => add.run(() => addReadyAction({ company, readyId: id }))}
    >
      <ListRowIcon>
        <MessagesSquareIcon />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>{title}</ListRowTitle>
      </ListRowContent>
      <RowPlus />
    </ListRowButton>
  );
}
