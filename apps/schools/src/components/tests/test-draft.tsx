"use client";

import { getClassWorkPath, getGivePath } from "@/lib/school-paths";
import { changeTestAction, dropTestAction, giveTestAction } from "@/lib/tests/test-actions";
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
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { FormSheet } from "../app/form-sheet";
import { AddQuestion } from "./add-question";
import { DraftQuestions } from "./draft-questions";
import { FitStudents } from "./fit-students";
import { TestWays } from "./test-ways";
import { TestWhen, type When, isGoodWhen, toSentWhen } from "./test-when";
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
  const id = useId();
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
      <Field>
        <FieldLabel htmlFor={id}>{t("Title")}</FieldLabel>
        <Input
          autoComplete="off"
          autoFocus
          id={id}
          maxLength={MAX_TITLE}
          onChange={({ target }) => setTitle(target.value)}
          value={title}
        />
      </Field>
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
  const showLength = useTestLength();
  const [isAdding, setIsAdding] = useState(false);
  const [when, setWhen] = useState<When>({ day: test.today, ends: "", starts: "" });

  const {
    classId,
    classSubjectId,
    exam,
    isFirst,
    languages,
    minutes,
    offersCards,
    questions,
    students,
    title,
    way,
  } = test;

  const isOnScreens = way === "screens";
  const isReady = questions.length > 0 && (!isOnScreens || isGoodWhen(when, test.today));

  const language = questions[0]?.language ?? languages[0] ?? "en";

  const give = () =>
    change(() => giveTestAction({ assignmentId, when: isOnScreens ? toSentWhen(when) : null }), {
      onDone: () => {
        globalThis.scrollTo({ top: 0 });

        if (way === "paper") {
          onPrint();
        }
      },
    });

  return (
    <PlaceChildPage
      actions={<DraftMenu assignmentId={assignmentId} title={title} />}
      back={{ href: getGivePath({ classId, subjectId: classSubjectId }), label: t("Give work") }}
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
      readout={
        <Button onClick={() => setIsAdding(true)} size="lg" variant="outline">
          <PlusIcon aria-hidden="true" data-icon="inline-start" />
          {t({
            description: "[test-question] Puts one more question in a test.",
            id: "addTestQuestion",
            message: "Add a question",
          })}
        </Button>
      }
      subtitle={
        exam &&
        [
          showLength({ of: exam.questions, questions: questions.length }),
          minutes && t("{minutes, number} min", { minutes }),
        ]
          .filter(Boolean)
          .join(" · ")
      }
      title={title}
    >
      <div className="flex flex-col gap-10 lg:grid lg:grid-cols-[minmax(0,1fr)_18rem] lg:gap-x-16">
        <DraftQuestions
          assignmentId={assignmentId}
          questions={questions}
          skillNames={test.skillNames}
        />
        <div className="flex flex-col gap-9">
          <TestWays
            assignmentId={assignmentId}
            isFirst={isFirst}
            offersCards={offersCards}
            rules={test}
          />
          {isOnScreens && <TestWhen onChange={setWhen} today={test.today} when={when} />}
          {way !== "cards" && (
            <FitStudents
              assignmentId={assignmentId}
              mayBeShort={!picksItself(test)}
              students={students}
            />
          )}
        </div>
      </div>
      {isAdding && (
        <AddQuestion
          assignmentId={assignmentId}
          language={language}
          onClose={() => setIsAdding(false)}
        />
      )}
    </PlaceChildPage>
  );
}
