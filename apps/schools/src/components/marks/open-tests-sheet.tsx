"use client";

import { endTestAction } from "@/lib/tests/test-actions";
import { useChange } from "@/lib/use-change";
import { type SeenGrades } from "@zoonk/core/schools/marks/see-grades";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { Button } from "@zoonk/ui/components/button";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { useExtracted } from "next-intl";
import { useId } from "react";

type OpenTest = SeenGrades["terms"][number]["openTests"][number];

function OpenTestSection({ test: { assignmentId, students, title } }: { test: OpenTest }) {
  const t = useExtracted();
  const titleId = useId();
  const { change, pending } = useChange();

  const words = {
    going: t({ description: "A student in the middle of a test.", message: "Still taking it" }),
    mayRetry: t({
      description: "A student who took a test and may take it once more.",
      message: "Can try again",
    }),
    notTaken: t({
      description: "A student who can still take a test and hasn't started it.",
      message: "Hasn’t taken it",
    }),
    pageMissing: t({
      description: "Not every page of a student's paper test was read yet.",
      message: "A page is missing",
    }),
  };

  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-3">
        <h3 className="min-w-0 truncate font-medium" id={titleId}>
          {title}
        </h3>
        <Button
          busy={pending}
          onClick={() => change(() => endTestAction({ assignmentId }))}
          variant="outline"
        >
          {t({
            description:
              "[button] Closes a test for the class, with what each student said so far.",
            message: "End the test",
          })}
        </Button>
      </div>
      <ListGroup>
        {students.map(({ enrollmentId, is, name }) => (
          <ListRow className="items-center" key={enrollmentId}>
            <ListRowContent>
              <ListRowTitle className="font-normal">{name}</ListRowTitle>
            </ListRowContent>
            <ListRowTrailing className="font-sans">{words[is]}</ListRowTrailing>
          </ListRow>
        ))}
      </ListGroup>
    </section>
  );
}

/** What a term waits for before it closes: tests somebody can still add to, and what ends each one. */
export function OpenTestsSheet({
  onClose,
  tests,
}: {
  onClose: () => void;
  tests: readonly OpenTest[];
}) {
  const t = useExtracted();

  return (
    <Drawer onOpenChange={(open) => !open && onClose()} open>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>
            {t({
              description: "Over the tests that keep a term from being closed.",
              message: "Tests still open",
            })}
          </DrawerTitle>
        </SheetHeader>
        <DrawerContent className="flex flex-col gap-8 pt-2">
          {tests.map((test) => (
            <OpenTestSection key={test.assignmentId} test={test} />
          ))}
        </DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}
