"use client";

import { getClassWorkPath, getShowLessonPath } from "@/lib/school-paths";
import { takeBackWork } from "@/lib/work/take-back-work";
import { type NamedAssignment } from "@zoonk/core/schools/work/get-class-work";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { TaskHeaderMenu } from "@zoonk/learn/_components/task-header";
import { LearnLink } from "@zoonk/learn/learn-link";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { showErrorToast, showSuccessToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { FileTextIcon, MonitorIcon, Undo2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { TextFirst } from "../writing/text-first";

/** What was asked of the class, as it reads it. */
function TaskSheet({
  onClose,
  readAloud,
  task: { prompt, texts, title },
}: {
  onClose: () => void;
  /** The text a class reads aloud. */
  readAloud: string | null;
  task: Pick<NamedAssignment, "prompt" | "texts" | "title">;
}) {
  return (
    <Drawer onOpenChange={(open) => !open && onClose()} open>
      <DrawerPopup opensOnField={false}>
        <SheetHeader>
          <DrawerTitle>{title}</DrawerTitle>
        </SheetHeader>
        <DrawerContent className="flex flex-col gap-4 pt-1">
          {(prompt || readAloud) && (
            <p className="leading-7 wrap-anywhere whitespace-pre-line">{prompt || readAloud}</p>
          )}
          {texts.map((text) => (
            <TextFirst key={text.title} linksToSource text={text} />
          ))}
        </DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}

/** What's rarer about something given: what it asked, going through it together, and taking it back. */
export function GivenMenu({
  given,
  readAloud,
}: {
  given: NamedAssignment;
  readAloud: string | null;
}) {
  const t = useExtracted();
  const router = useRouter();
  const failed = useChangeSaveFailed();
  const [isTaking, startTaking] = useTransition();
  const [isReading, setIsReading] = useState(false);
  const { canTakeBack, classId, classSubjectId, id, lessonId, mayShow, prompt, texts } = given;
  const hasTask = Boolean(prompt) || texts.length > 0 || readAloud !== null;

  if (!hasTask && !canTakeBack && !(mayShow && lessonId)) {
    return null;
  }

  // Only while no student has opened it and it has no grade, so nothing of theirs is lost.
  const takeBack = () =>
    startTaking(async () => {
      const { data: isBack } = await safeAsync(() => takeBackWork(id));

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
    <>
      <TaskHeaderMenu>
        {hasTask && (
          <DropdownMenuItem onClick={() => setIsReading(true)}>
            <FileTextIcon aria-hidden="true" />
            {t({ description: "[button] Shows what a class was asked to do.", message: "See it" })}
          </DropdownMenuItem>
        )}
        {mayShow && lessonId && (
          <DropdownMenuItem
            render={
              <LearnLink
                href={getShowLessonPath({
                  classId,
                  from: { givenId: id },
                  lessonId,
                  subjectId: classSubjectId,
                })}
              />
            }
          >
            <MonitorIcon aria-hidden="true" />
            {t({
              description: "[button] Goes through a lesson with the whole class, on its wall.",
              message: "Show it to the class",
            })}
          </DropdownMenuItem>
        )}
        {canTakeBack && (
          <DropdownMenuItem disabled={isTaking} onClick={takeBack}>
            <Undo2Icon aria-hidden="true" />
            {t({
              description: "[button] A teacher takes back work they gave, before anyone opened it.",
              message: "Take it back",
            })}
          </DropdownMenuItem>
        )}
      </TaskHeaderMenu>
      {isReading && (
        <TaskSheet onClose={() => setIsReading(false)} readAloud={readAloud} task={given} />
      )}
    </>
  );
}
