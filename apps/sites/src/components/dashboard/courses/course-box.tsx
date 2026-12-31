"use client";

import { MAX_COURSE_WORDS } from "@zoonk/core/brands/problems/brand-request-contract";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { useReadableFiles } from "@zoonk/learn/_components/use-readable-files";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { COMPANY_BOX_CLASSES, CompanyBoxButton } from "@zoonk/learn/company/problem-box";
import { AttachedChips } from "@zoonk/learn/onboarding/entry/attached-chips";
import { ComposerBox } from "@zoonk/learn/onboarding/entry/goal-box";
import { useGoalFieldAction } from "@zoonk/learn/onboarding/entry/goal-field";
import { Button } from "@zoonk/ui/components/button";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { Toggle } from "@zoonk/ui/components/toggle";
import { LockIcon, PaperclipIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { startTransition, useState } from "react";
import { PickMaterial } from "../sources/pick-material";
import { useCourseMaterial } from "./use-course-material";
import { useWriteCourse } from "./use-write-course";

/** The box customers use, from the company's side: what people will be able to do. */
export function CourseBox() {
  const t = useExtracted();
  const language = useAppLocale();
  const { starting, write } = useWriteCourse();
  const [teamOnly, setTeamOnly] = useState(false);
  // The form resets to these as it sends, so words that don't go stay in the box.
  const [heldWords, setHeldWords] = useState<string>();
  const [picking, setPicking] = useState(false);
  const material = useCourseMaterial();
  const readFiles = useReadableFiles();

  const goal = useGoalFieldAction({
    onSend: (words) => {
      startTransition(() => setHeldWords(words));

      if (words.length > MAX_COURSE_WORDS) {
        showErrorToast(t("Say it in one short line."));
      } else {
        write({ language, teamOnly, words }, () => material.send(teamOnly ? "team" : "product"));
      }
    },
  });

  return (
    <>
      <ComposerBox
        autoFocusOnPointer
        classNames={COMPANY_BOX_CLASSES}
        defaultValue={heldWords}
        example={t({
          description:
            "The empty box's example on a company's New course page, after “People will be able to”. It fits any product.",
          message: "set it up in five minutes…",
        })}
        goal={goal}
        label={t("People will be able to")}
        material={
          material.chips.length > 0 && (
            <AttachedChips
              items={material.chips}
              onRemove={starting ? undefined : material.remove}
            />
          )
        }
        onDropFiles={(files) =>
          material.add(readFiles(files).map((file) => ({ file, kind: "file" })))
        }
        readOnly={starting}
      >
        <div className="flex min-w-0 flex-wrap items-center gap-1">
          <Button
            aria-haspopup="dialog"
            className="text-muted-foreground"
            disabled={starting}
            icon={<PaperclipIcon aria-hidden="true" />}
            onClick={() => setPicking(true)}
            type="button"
            variant="ghost"
          >
            <span className="max-sm:sr-only">{t("Add a file or link")}</span>
          </Button>
          <Toggle disabled={starting} onPressedChange={setTeamOnly} pressed={teamOnly}>
            <LockIcon aria-hidden="true" />
            {t({
              description: "A switch: only the company's own people can open the new course.",
              message: "Team only",
            })}
          </Toggle>
        </div>
        <CompanyBoxButton busy={starting}>
          {t({ description: "Starts writing a new course.", message: "Write it" })}
        </CompanyBoxButton>
      </ComposerBox>

      {picking && (
        <Drawer onOpenChange={setPicking} open>
          <DrawerPopup>
            <SheetHeader>
              <DrawerTitle>{t("Add a file or link")}</DrawerTitle>
            </SheetHeader>
            <DrawerContent className="pt-2 pb-6">
              <PickMaterial
                onPick={(picked) => {
                  material.add([picked]);
                  setPicking(false);
                }}
              />
            </DrawerContent>
          </DrawerPopup>
        </Drawer>
      )}
    </>
  );
}
