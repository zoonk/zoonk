"use client";

import { useChange } from "@/components/use-change";
import { setCourseMarkAction, writeCourseTestAction } from "@/lib/actions/training-actions";
import { getLessonEditPath } from "@/lib/training-paths";
import {
  ListRowButton,
  ListRowContent,
  ListRowLeading,
  ListRowLinkWithAction,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { StatusMark } from "@zoonk/learn/_components/status-mark";
import { RefreshUntilReady } from "@zoonk/learner-web/lib/http/refresh-until-ready";
import { Button } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { Spinner } from "@zoonk/ui/components/spinner";
import { CircleAlertIcon, ListChecksIcon, PlusIcon, SettingsIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { type SeenTraining } from "./course-draft";
import { useCourseRefusals } from "./use-refusals";
import { type WritingCost, useWritingPrice } from "./writing-price";

type Test = NonNullable<SeenTraining["test"]>;

const MARKS = [50, 60, 70, 80, 90, 100] as const;

/** What it takes to pass, once people are asked it. */
function MarkField({
  busy,
  mark,
  onChange,
}: {
  busy: boolean;
  mark: number;
  onChange: (mark: number) => void;
}) {
  const t = useExtracted();
  const id = useId();

  return (
    <Field>
      <FieldLabel htmlFor={id}>
        {t({
          description: "Label over the share of right answers a test at work needs.",
          message: "To pass",
        })}
      </FieldLabel>
      <NativeSelect
        disabled={busy}
        id={id}
        onChange={({ target }) => onChange(Number(target.value))}
        value={mark}
      >
        {[...new Set([...MARKS, mark])]
          .toSorted((a, b) => a - b)
          .map((each) => (
            <NativeSelectOption key={each} value={each}>
              {each}%
            </NativeSelectOption>
          ))}
      </NativeSelect>
    </Field>
  );
}

/** Has the test written, or changes what it takes to pass, has it written again and takes it out. */
function TestSheet({
  company,
  cost,
  onClose,
  training: { editions, id: trainingId, test },
}: {
  company: string;
  cost: WritingCost;
  onClose: () => void;
  training: SeenTraining;
}) {
  const t = useExtracted();
  const refusals = useCourseRefusals();
  const toPrice = useWritingPrice(cost);
  const writing = useChange();
  const setting = useChange();
  const busy = writing.pending || setting.pending;

  const write = () =>
    writing.change(() => writeCourseTestAction(company, { trainingId }), {
      onReady: onClose,
      refusals,
    });

  const setMark = (mark: number | null, onReady?: () => void) =>
    setting.change(() => setCourseMarkAction(company, { mark, trainingId }), { onReady, refusals });

  return (
    <Drawer onOpenChange={(open) => !open && !busy && onClose()} open>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>
            {t({
              description: "Title of a sheet that adds a test to the end of a company's course.",
              message: "End with a test",
            })}
          </DrawerTitle>
          <DrawerDescription>
            {t({
              description: "Under “End with a test”, for whoever writes a company's course.",
              message:
                "Questions about its lessons. Whoever doesn’t pass can try again, and you see “passed” or “not yet”.",
            })}
          </DrawerDescription>
        </SheetHeader>
        <DrawerContent className="flex flex-col gap-6 pt-2 pb-6">
          {test && test.mark !== null && (
            <MarkField busy={busy} mark={test.mark} onChange={(mark) => setMark(mark)} />
          )}
          <div className="flex flex-col gap-2">
            <Button
              busy={writing.pending}
              disabled={setting.pending}
              onClick={write}
              size="lg"
              variant={test ? "outline" : "default"}
            >
              {test
                ? t({
                    description: "A button. Has a test's questions written again.",
                    message: "Write it again",
                  })
                : t({ description: "A button. Has a course's test written.", message: "Write it" })}
            </Button>
            <p className="text-muted-foreground text-center text-xs">{toPrice(editions.length)}</p>
          </div>
        </DrawerContent>
        {test && (
          <DrawerFooter>
            <Button
              busy={setting.pending}
              className="flex-1"
              disabled={writing.pending}
              onClick={() => setMark(null, onClose)}
              size="lg"
              variant="ghost"
            >
              {t({
                description: "A button. Takes a part out of a course.",
                message: "Take it out",
              })}
            </Button>
          </DrawerFooter>
        )}
      </DrawerPopup>
    </Drawer>
  );
}

/** Whether somebody read it counts until people are asked it. After that a check would say they passed. */
function TestMark({ isAsked, test: { isRead, writing } }: { isAsked: boolean; test: Test }) {
  const t = useExtracted();

  if (writing === "writing" || writing === "notStarted") {
    return <Spinner aria-label={t("Getting ready…")} />;
  }

  if (writing === "failed") {
    return (
      <CircleAlertIcon aria-label={t("Couldn’t be written")} className="text-warning size-4" />
    );
  }

  return isRead && !isAsked ? (
    <StatusMark
      label={t({ description: "Somebody opened this lesson.", message: "Read" })}
      status="done"
    />
  ) : (
    <ListChecksIcon aria-hidden="true" className="text-muted-foreground size-4" />
  );
}

/** A course's last row: the test it ends with, or the way to add one. */
export function CourseTest({
  company,
  cost,
  training,
}: {
  company: string;
  cost: WritingCost;
  training: SeenTraining;
}) {
  const t = useExtracted();
  const [isOpen, setIsOpen] = useState(false);
  const { id: trainingId, state, test } = training;
  const isWritten = test?.writing === "written";

  const status = test
    ? (isWritten &&
        test.isOld &&
        t({ description: "The first language changed since.", message: "Out of date" })) ||
      (isWritten && !test.isPlaced && t("To read")) ||
      null
    : null;

  return (
    <li>
      {test ? (
        <ListRowLinkWithAction
          action={
            <Button
              aria-label={t({
                description: "A button. Opens what it takes to pass a course's test.",
                message: "Change the test",
              })}
              edge="end"
              icon={<SettingsIcon aria-hidden="true" />}
              onClick={() => setIsOpen(true)}
              size="icon-sm"
              variant="ghost"
            />
          }
          href={getLessonEditPath({ company, lessonId: test.id, trainingId })}
        >
          <ListRowLeading>
            <TestMark isAsked={state === "ready" && test.isPlaced} test={test} />
          </ListRowLeading>
          <ListRowContent>
            <ListRowTitle>{test.title}</ListRowTitle>
          </ListRowContent>
          {status && <ListRowTrailing>{status}</ListRowTrailing>}
        </ListRowLinkWithAction>
      ) : (
        <ListRowButton chevron={false} onClick={() => setIsOpen(true)}>
          <ListRowLeading>
            <PlusIcon aria-hidden="true" className="text-muted-foreground size-4" />
          </ListRowLeading>
          <ListRowContent>
            <ListRowTitle>
              {t({
                description: "Title of a sheet that adds a test to the end of a company's course.",
                message: "End with a test",
              })}
            </ListRowTitle>
          </ListRowContent>
        </ListRowButton>
      )}
      {test && !isWritten && test.writing !== "failed" && (
        <RefreshUntilReady again={t("Check again")} />
      )}
      {isOpen && (
        <TestSheet
          company={company}
          cost={cost}
          onClose={() => setIsOpen(false)}
          training={training}
        />
      )}
    </li>
  );
}
