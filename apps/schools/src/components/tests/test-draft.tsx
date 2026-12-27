"use client";

import { TextField } from "@/components/app/text-field";
import { getClassWorkPath, getGivePath } from "@/lib/school-paths";
import { changeTestAction, dropTestAction, giveTestAction } from "@/lib/tests/test-actions";
import { makeClassTest } from "@/lib/tests/test-making";
import { useChange } from "@/lib/use-change";
import { type TestPage } from "@zoonk/core/schools/tests/get-test";
import { picksItself } from "@zoonk/core/schools/tests/test-rules";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { TaskHeaderMenu } from "@zoonk/learn/_components/task-header";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BottomBar } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { cn } from "@zoonk/ui/lib/utils";
import { PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { useState } from "react";
import { FormSheet } from "../app/form-sheet";
import { AddQuestion } from "./add-question";
import { DraftQuestions } from "./draft-questions";
import { FitStudents } from "./fit-students";
import { TestWays } from "./test-ways";
import { TestWhen, type When, isGoodWhen, toSentWhen } from "./test-when";
import { useTestDays } from "./use-test-days";
import { useTestLength } from "./use-test-length";
import { useTestReasons } from "./use-test-reasons";

const MAX_TITLE = 120;

function RenameSheet({
  assignmentId,
  onClose,
  title: before,
}: {
  assignmentId: string;
  onClose: () => void;
  title: string;
}) {
  const t = useExtracted();
  const { change, pending } = useChange(useTestReasons());
  const [title, setTitle] = useState(before);

  return (
    <FormSheet
      busy={pending}
      canSave={title.trim().length > 0}
      onClose={onClose}
      onSubmit={() =>
        change(
          () => changeTestAction({ assignmentId, change: { kind: "title", title: title.trim() } }),
          { onDone: onClose },
        )
      }
      title={t("Rename the test")}
    >
      <TextField
        autoComplete="off"
        autoFocus
        label={t("Title")}
        maxLength={MAX_TITLE}
        onChange={setTitle}
        value={title}
      />
    </FormSheet>
  );
}

function DraftMenu({ assignmentId, title }: { assignmentId: string; title: string }) {
  const t = useExtracted();
  const router = useRouter();
  const { change, pending } = useChange(useTestReasons());
  const [isRenaming, setIsRenaming] = useState(false);

  return (
    <>
      <TaskHeaderMenu>
        <DropdownMenuItem onClick={() => setIsRenaming(true)}>
          <PencilIcon aria-hidden="true" />
          {t("Rename")}
        </DropdownMenuItem>
        <DropdownMenuItem
          disabled={pending}
          onClick={() =>
            change(() => dropTestAction(assignmentId), {
              onDone: ({ classId }) => router.push(getClassWorkPath(classId)),
            })
          }
        >
          <Trash2Icon aria-hidden="true" />
          {t("Delete")}
        </DropdownMenuItem>
      </TaskHeaderMenu>
      {isRenaming && (
        <RenameSheet
          assignmentId={assignmentId}
          onClose={() => setIsRenaming(false)}
          title={title}
        />
      )}
    </>
  );
}

/**
 * What its teacher picked, or what's likeliest: paper is printed ahead, for the next time the class meets, and
 * screens and cards are for today. Hours are only a screen's.
 */
function startWhen({
  picked,
  test: { firstDay, nextDay, round, way },
}: {
  picked: When | null;
  test: Pick<TestPage, "firstDay" | "nextDay" | "round" | "way">;
}): When {
  if (way === "screens") {
    const { ends = "", lastDay = "", starts = "" } = picked ?? {};
    return { day: picked?.day || firstDay, ends, lastDay, starts };
  }

  const anyDay = round ? firstDay : "";
  const usual = way === "paper" ? (nextDay ?? anyDay) : firstDay;
  return { day: picked?.day ?? usual, ends: "", lastDay: "", starts: "" };
}

/** What says a test apart from its title: whom it's for when it isn't everybody, how long it is, and its last day. */
function useAbout() {
  const t = useExtracted();
  const format = useFormatter();
  const showLength = useTestLength();
  const showDays = useTestDays();

  return ({ className, exam, isForAll, minutes, questions, round, students, today }: TestPage) => {
    const time = minutes && t("{minutes, number} min", { minutes });

    const parts = round
      ? [className, showDays({ day: round.lastDay, opensOn: round.firstDay, today }), time]
      : [
          !isForAll && format.list(students.map(({ name }) => name.full)),
          exam && showLength({ of: exam.questions, questions: questions.length }),
          exam && time,
        ];

    return parts.filter(Boolean).join(" · ");
  };
}

/** A test being made: its questions on one side, how the class answers it on the other, and one press to give it. */
export function TestDraft({
  assignmentId,
  isPrinting,
  onPrint,
  test,
}: {
  assignmentId: string;
  isPrinting: boolean;
  onPrint: () => void;
  test: TestPage;
}) {
  const t = useExtracted();
  const { change, pending } = useChange(useTestReasons());
  const showAbout = useAbout();
  const [isAdding, setIsAdding] = useState(false);
  const [picked, setPicked] = useState<When | null>(null);

  const {
    classId,
    classSubjectId,
    isFirst,
    isForAll,
    offersCards,
    questions,
    round,
    students,
    title,
    way,
  } = test;

  const isOnScreens = way === "screens";
  const when = startWhen({ picked, test });

  const last = round?.lastDay;
  // What an office made is its own to change: the class's teacher says how, when and who needs it another way.
  const making = round ? null : makeClassTest(assignmentId);

  const isReady =
    questions.length > 0 && isGoodWhen({ hasHours: isOnScreens, last, today: test.firstDay, when });

  const give = () =>
    change(() => giveTestAction({ assignmentId, when: toSentWhen(when) }), {
      onDone: () => {
        globalThis.scrollTo({ top: 0 });

        if (way === "paper") {
          onPrint();
        }
      },
    });

  return (
    <PlaceChildPage
      actions={making && <DraftMenu assignmentId={assignmentId} title={title} />}
      back={
        round
          ? { href: "/today", label: t("Today") }
          : { href: getGivePath({ classId, subjectId: classSubjectId }), label: t("Give work") }
      }
      bar={
        <BottomBar>
          <EnterButton busy={pending || isPrinting} disabled={!isReady} onClick={give}>
            {way === "paper"
              ? t({
                  description: "[button] Gives a test to a class and prints one for each student.",
                  message: "{count, plural, one {Print # test} other {Print # tests}}",
                  values: { count: students.length },
                })
              : t({ description: "[button] Gives the work to the students.", message: "Give it" })}
          </EnterButton>
        </BottomBar>
      }
      action={
        making && (
          <Button onClick={() => setIsAdding(true)} size="lg" variant="outline">
            <PlusIcon aria-hidden="true" />
            <span className="max-sm:sr-only">
              {t({
                description: "[test-question] Puts one more question in a test.",
                id: "addTestQuestion",
                message: "Add a question",
              })}
            </span>
          </Button>
        )
      }
      subtitle={showAbout(test)}
      title={title}
    >
      <div className="flex flex-col gap-10 lg:grid lg:grid-cols-[minmax(0,1fr)_18rem] lg:gap-x-16">
        <DraftQuestions making={making} questions={questions} skillNames={test.skillNames} />
        <div className={cn("flex flex-col gap-9", round && "max-lg:order-first")}>
          <TestWays
            assignmentId={assignmentId}
            isFirst={isFirst}
            isForAll={isForAll}
            isLocked={round !== null}
            offersCards={offersCards}
            rules={test}
          />
          <TestWhen
            hasHours={isOnScreens}
            last={last}
            onChange={setPicked}
            today={test.firstDay}
            when={when}
          />
          {way !== "cards" && (
            <FitStudents
              assignmentId={assignmentId}
              mayBeShort={!picksItself(test)}
              students={students}
            />
          )}
        </div>
      </div>
      {isAdding && making && <AddQuestion making={making} onClose={() => setIsAdding(false)} />}
    </PlaceChildPage>
  );
}
