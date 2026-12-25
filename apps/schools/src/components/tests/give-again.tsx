"use client";

import { getTestPath } from "@/lib/school-paths";
import { copyTestAction } from "@/lib/tests/test-actions";
import { useChange } from "@/lib/use-change";
import { type ClassForTest } from "@zoonk/core/schools/tests/get-test";
import {
  ListGroup,
  ListRowBody,
  ListRowButton,
  ListRowContent,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { useExtracted } from "next-intl";
import { useTestReasons } from "./use-test-reasons";

/** Starts a draft from a test somebody gave before, and opens it to change like any other. */
export function useCopyTest() {
  const router = useRouter();
  const { change, pending } = useChange(useTestReasons());

  return {
    copy: (made: { assignmentId: string; classSubjectId: string }) =>
      change(() => copyTestAction(made), {
        onDone: ({ assignmentId }) => router.push(getTestPath(assignmentId)),
      }),
    pending,
  };
}

function ClassRow({
  name,
  onPick,
  pending,
  schoolName,
}: Pick<ClassForTest, "name" | "schoolName"> & { onPick: () => void; pending: boolean }) {
  return (
    <ListRowButton aria-busy={pending || undefined} disabled={pending} onClick={onPick}>
      <ListRowBody>
        <ListRowContent>
          <ListRowTitle>{name}</ListRowTitle>
        </ListRowContent>
        {schoolName && <ListRowTrailing className="font-sans">{schoolName}</ListRowTrailing>}
      </ListRowBody>
    </ListRowButton>
  );
}

/** Which other class of theirs gets the same test. */
export function GiveAgain({
  assignmentId,
  classes,
  onClose,
}: {
  assignmentId: string;
  classes: readonly ClassForTest[];
  onClose: () => void;
}) {
  const t = useExtracted();
  const { copy, pending } = useCopyTest();

  return (
    <Drawer onOpenChange={(open) => !open && !pending && onClose()} open>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>{t("Give to another class")}</DrawerTitle>
        </SheetHeader>
        <DrawerContent className="pt-1 pb-4">
          <ListGroup>
            {classes.map(({ classSubjectId, ...one }) => (
              <ClassRow
                {...one}
                key={classSubjectId}
                onPick={() => copy({ assignmentId, classSubjectId })}
                pending={pending}
              />
            ))}
          </ListGroup>
        </DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}
