"use client";

import { getClassWorkPath } from "@/lib/school-paths";
import { takeBackWork } from "@/lib/work/take-back-work";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { TaskHeaderMenu } from "@zoonk/learn/_components/task-header";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { showErrorToast, showSuccessToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { Undo2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useTransition } from "react";

/** Only while no student has opened it and it has no grade, so nothing of theirs is lost. */
export function TakeBackMenu({ assignmentId, classId }: { assignmentId: string; classId: string }) {
  const t = useExtracted();
  const router = useRouter();
  const failed = useChangeSaveFailed();
  const [isTaking, startTaking] = useTransition();

  const takeBack = () =>
    startTaking(async () => {
      const { data: isBack } = await safeAsync(() => takeBackWork(assignmentId));

      if (isBack) {
        showSuccessToast(t("Taken back"));
        router.push(getClassWorkPath(classId));
      } else if (isBack === false) {
        showErrorToast(t("This can’t be changed anymore."));
        router.refresh();
      } else {
        failed();
      }
    });

  return (
    <TaskHeaderMenu>
      <DropdownMenuItem disabled={isTaking} onClick={takeBack}>
        <Undo2Icon aria-hidden="true" />
        {t({
          description: "[button] A teacher takes back work they gave, before anyone opened it.",
          message: "Take it back",
        })}
      </DropdownMenuItem>
    </TaskHeaderMenu>
  );
}
