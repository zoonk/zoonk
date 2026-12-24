"use client";

import {
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowLeading,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { TASK_COLUMN_CLASS } from "@zoonk/learn/_components/task-layout";
import { PartCount } from "@zoonk/learn/language/conversation/part-count";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { TargetIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { GoalMark } from "./practice-parts";

type Goals = { done: readonly boolean[]; goals: readonly string[] };

export function CallGoalsCount({ done, goals }: Goals) {
  return <PartCount done={done.filter(Boolean).length} total={goals.length} />;
}

export function CallGoals({ done, goals }: Goals) {
  const t = useExtracted();

  return (
    <ul className="flex flex-col gap-3">
      {goals.map((goal, index) => (
        <li className="flex items-center gap-3" key={goal}>
          <GoalMark
            isDone={done[index] ?? false}
            label={
              done[index]
                ? t({
                    description: "[completion-status] Somebody did this.",
                    id: "studyItemDone",
                    message: "Done",
                  })
                : t({
                    description:
                      "[goal-status] Somebody hasn't done it, or hasn't passed it, so far.",
                    id: "notYet",
                    message: "Not yet",
                  })
            }
          />
          <span>{goal}</span>
        </li>
      ))}
    </ul>
  );
}

/** The same goals behind a row, where there's no room beside the call. */
export function CallGoalsRow(props: Goals) {
  const t = useExtracted();
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <div className={TASK_COLUMN_CLASS}>
        <ListRowButton aria-haspopup="dialog" onClick={() => setIsOpen(true)}>
          <ListRowLeading>
            <ListRowIcon>
              <TargetIcon />
            </ListRowIcon>
          </ListRowLeading>
          <ListRowContent>
            <ListRowTitle>{t("Call goals")}</ListRowTitle>
          </ListRowContent>
          <ListRowTrailing>
            <CallGoalsCount {...props} />
          </ListRowTrailing>
        </ListRowButton>
      </div>
      <Drawer onOpenChange={setIsOpen} open={isOpen}>
        <DrawerPopup>
          <SheetHeader>
            <DrawerTitle>{t("Call goals")}</DrawerTitle>
          </SheetHeader>
          <DrawerContent>
            <CallGoals {...props} />
          </DrawerContent>
        </DrawerPopup>
      </Drawer>
    </>
  );
}
