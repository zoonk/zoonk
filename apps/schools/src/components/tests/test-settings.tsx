"use client";

import { changeTestAction } from "@/lib/tests/test-actions";
import { useChange } from "@/lib/use-change";
import { type TestPage } from "@zoonk/core/schools/tests/get-test";
import { picksItself } from "@zoonk/core/schools/tests/test-rules";
import { SwitchSettingRow } from "@zoonk/learn/_components/setting-rows";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { useExtracted } from "next-intl";
import { useOptimistic } from "react";
import { FitStudents } from "./fit-students";
import { TestNumbers } from "./test-numbers";
import { useTestReasons } from "./use-test-reasons";

/** Whether there's anything to change about how this test goes. */
export function hasSettings({ offersCards, round, way }: TestPage): boolean {
  return !round || offersCards || way !== "cards";
}

/** A class with no device can hold up cards, asked together. */
function CardsSwitch({ assignmentId, way }: { assignmentId: string } & Pick<TestPage, "way">) {
  const t = useExtracted();
  const { change } = useChange(useTestReasons());
  const [isOn, show] = useOptimistic(way === "cards");

  return (
    <SwitchSettingRow
      checked={isOn}
      label={t({
        description:
          "A switch: a class answers a test together, holding up paper cards for the teacher's phone to read.",
        message: "Answer together, with cards",
      })}
      onCheckedChange={(next) =>
        change(
          () =>
            changeTestAction({
              assignmentId,
              change: { kind: "way", way: next ? "cards" : "paper" },
            }),
          { show: () => show(next) },
        )
      }
    />
  );
}

/** Everything about a test that's already answered the usual way. Each choice saves by itself. */
export function TestSettings({
  assignmentId,
  onClose,
  test,
}: {
  assignmentId: string;
  onClose: () => void;
  test: TestPage;
}) {
  const t = useExtracted();
  const { isFirst, isForAll, offersCards, round, students, way } = test;

  return (
    <Drawer onOpenChange={(open) => !open && onClose()} open>
      <DrawerPopup opensOnField={false}>
        <SheetHeader>
          <DrawerTitle>
            {t({ description: "[button] Opens what can be changed.", message: "Change it" })}
          </DrawerTitle>
        </SheetHeader>
        <DrawerContent className="flex flex-col gap-7 pt-2">
          {!round && (
            <TestNumbers
              assignmentId={assignmentId}
              isFirst={isFirst}
              isForAll={isForAll}
              rules={test}
            />
          )}
          {way !== "cards" && (
            <FitStudents
              assignmentId={assignmentId}
              mayBeShort={!picksItself(test)}
              students={students}
            />
          )}
          {offersCards && <CardsSwitch assignmentId={assignmentId} way={way} />}
        </DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}
