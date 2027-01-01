"use client";

import {
  addRoundTestsAction,
  changeRoundAction,
  changeRoundTestAction,
  fixRoundKeyAction,
  keepRoundKeyAction,
} from "@/lib/rounds/round-actions";
import { getRoundPath } from "@/lib/rounds/round-paths";
import { makeRoundTest } from "@/lib/tests/test-making";
import { useChange } from "@/lib/use-change";
import { readName } from "@zoonk/core/schools/places/read-name";
import { type RoundPage } from "@zoonk/core/schools/rounds/get-round";
import { type RoundTestStart } from "@zoonk/core/schools/rounds/make-round";
import { type SeenRoundTest } from "@zoonk/core/schools/rounds/see-round";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { EnterButton, EnterLink } from "@zoonk/learn/_components/enter-button";
import { TaskHeaderMenu } from "@zoonk/learn/_components/task-header";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useFormatShare } from "@zoonk/learn/_utils/percent";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BottomBar } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { Toggle } from "@zoonk/ui/components/toggle";
import { cn } from "@zoonk/ui/lib/utils";
import { ClockIcon, HistoryIcon, KeyRoundIcon, Trash2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { Choices } from "../app/choices";
import { FormSheet } from "../app/form-sheet";
import { SchoolLink } from "../app/school-link";
import { MakeFirstQuestions } from "../library/make-questions";
import { getKindPicture } from "../look/kind-stickers";
import { SchoolCover } from "../look/school-cover";
import { AddQuestion } from "../tests/add-question";
import { AddQuestionButton } from "../tests/add-question-button";
import { DraftQuestions } from "../tests/draft-questions";
import { KeySheet } from "../tests/key-sheet";
import { useTestLength } from "../tests/use-test-length";
import { useRoundReasons } from "./use-round-reasons";

type Question = SeenRoundTest["questions"][number];

const HALF_HOUR = 30;
const MOST_HALVES = 4;
/** Half an hour at a time, up to two hours. */
const MINUTES = Array.from({ length: MOST_HALVES }, (_, index) => (index + 1) * HALF_HOUR);

/** How long a class has for it, the same for all of them. */
function TimeLimit({
  onClose,
  test: { id: roundTestId, minutes: before },
}: {
  onClose: () => void;
  test: SeenRoundTest;
}) {
  const t = useExtracted();
  const { change, pending } = useChange(useRoundReasons());

  const pick = (minutes: number | null) =>
    change(() => changeRoundTestAction({ change: { kind: "minutes", minutes }, roundTestId }), {
      onDone: onClose,
    });

  return (
    <FormSheet
      action={null}
      busy={pending}
      onClose={onClose}
      onSubmit={onClose}
      title={t("Time limit")}
    >
      <Choices label={t("Minutes")}>
        {[...MINUTES, null].map((minutes) => (
          <Toggle
            key={minutes ?? 0}
            onPressedChange={() => pick(minutes)}
            pressed={minutes === before}
            size="lg"
            variant="outline"
          >
            {minutes ?? t("No clock")}
          </Toggle>
        ))}
      </Choices>
    </FormSheet>
  );
}

/** Its time, and leaving this grade and subject out. */
function RoundTestMenu({ test }: { test: SeenRoundTest }) {
  const t = useExtracted();
  const router = useRouter();
  const { change, pending } = useChange(useRoundReasons());
  const [isTiming, setIsTiming] = useState(false);
  const { id: roundTestId, roundId } = test;

  return (
    <>
      <TaskHeaderMenu>
        <DropdownMenuItem onClick={() => setIsTiming(true)}>
          <ClockIcon aria-hidden="true" />
          {t("Time limit")}
        </DropdownMenuItem>
        <DropdownMenuItem
          disabled={pending}
          onClick={() =>
            change(
              () => changeRoundAction({ change: { kind: "dropTest", roundTestId }, roundId }),
              { onDone: () => router.push(getRoundPath(roundId)) },
            )
          }
        >
          <Trash2Icon aria-hidden="true" />
          {t("Delete")}
        </DropdownMenuItem>
      </TaskHeaderMenu>
      {isTiming && <TimeLimit onClose={() => setIsTiming(false)} test={test} />}
    </>
  );
}

/** Asked in the round before too, so the two can be compared. */
function AgainMark() {
  const t = useExtracted();

  return (
    <>
      <HistoryIcon aria-hidden="true" className="me-1.5 inline size-3.5 align-[-2px]" />
      <span className="sr-only">
        {t({
          description: "Beside a question of a test that the one before it asked too.",
          message: "Also in the last test",
        })}
      </span>
    </>
  );
}

/** Its key, to put right. In color while a teacher says it's wrong. */
function KeyButton({ classes, onOpen }: { classes: number; onOpen: () => void }) {
  const t = useExtracted();

  return (
    <Button
      aria-label={
        classes > 0
          ? t("{count, plural, one {# class says} other {# classes say}} the answer key is wrong", {
              count: classes,
            })
          : t("The answer key is wrong")
      }
      onClick={onOpen}
      size="icon"
      variant="ghost"
    >
      <KeyRoundIcon
        aria-hidden="true"
        className={cn(classes > 0 ? "text-warning" : "text-muted-foreground")}
      />
    </Button>
  );
}

/** How many got a question right, once everyone took it. The list's own line says what it is. */
function ShareRight({ share }: { share: number | undefined }) {
  const toShare = useFormatShare();

  return (
    share !== undefined && (
      <span className="text-muted-foreground w-12 text-end font-mono text-xs tabular-nums">
        {toShare(share)}
      </span>
    )
  );
}

/** One with nothing asked yet: what has to be made first, the questions there are, or the first one by hand. */
function BlankCover({
  onAdd,
  start,
  test: { gradeKey, roundId, subjectKey },
}: {
  onAdd: () => void;
  start: RoundTestStart | null;
  test: SeenRoundTest;
}) {
  const t = useExtracted();
  const showLength = useTestLength();
  const { change, pending } = useChange(useRoundReasons());
  const count = start?.count ?? 0;
  const picture = getKindPicture("test");
  const nothing = t("No questions yet");

  if (start?.making) {
    return <MakeFirstQuestions making={start.making} picture={picture} title={nothing} />;
  }

  const fill = () =>
    change(() => addRoundTestsAction({ gradeKeys: [gradeKey], roundId, subjectKey }));

  return (
    <CoverShelf>
      <SchoolCover
        actions={
          start && (
            <EnterButton busy={pending} onClick={count > 0 ? fill : onAdd} size="lg">
              {count > 0
                ? t({
                    description: "[button] Opens a new test with its questions already picked.",
                    message: "See the questions",
                  })
                : t({
                    description: "[test-question] Puts one more question in a test.",
                    id: "addTestQuestion",
                    message: "Add a question",
                  })}
            </EnterButton>
          )
        }
        picture={picture}
        title={count > 0 ? showLength({ questions: count }) : nothing}
      />
    </CoverShelf>
  );
}

/** What one grade is asked in one subject. Once classes have it, only a key that was wrong changes. */
export function RoundTestScreen({
  shares,
  start,
  test,
  wrongKeys,
}: {
  /** By question, how many got it right. Empty until it's over. */
  shares: Record<string, number>;
  /** What it could start with, for whoever may still fill one that's empty. */
  start: RoundTestStart | null;
  test: SeenRoundTest;
  wrongKeys: RoundPage["wrongKeys"];
}) {
  const t = useExtracted();
  const language = useAppLocale();
  const [isAdding, setIsAdding] = useState(false);
  const [fixing, setFixing] = useState<Question | null>(null);
  const { gradeName, id, isGiven, languages, mayChange, minutes, questions, roundId, title } = test;
  const making = mayChange && !isGiven ? makeRoundTest(id) : null;
  const isBlank = questions.length === 0;
  const addsOnCover = isBlank && !start?.making && !start?.count;
  const back = getRoundPath(roundId);

  const countWrong = (questionId: string) =>
    wrongKeys.find((one) => one.roundTestId === id && one.questionId === questionId)?.classes ?? 0;

  return (
    <PlaceChildPage
      action={making && !addsOnCover && <AddQuestionButton onClick={() => setIsAdding(true)} />}
      actions={making && <RoundTestMenu test={test} />}
      back={{ href: back, label: title }}
      bar={
        making &&
        !isBlank && (
          <BottomBar>
            <EnterLink href={back} link={SchoolLink}>
              {t("Done")}
            </EnterLink>
          </BottomBar>
        )
      }
      subtitle={[
        readName({ language, languages, name: gradeName }),
        minutes && t("{minutes, number} min", { minutes }),
      ]
        .filter(Boolean)
        .join(" · ")}
      title={readName({ language, languages, name: test.subjectName })}
    >
      {isBlank && <BlankCover onAdd={() => setIsAdding(true)} start={start} test={test} />}
      {Object.keys(shares).length > 0 && (
        <p className="text-muted-foreground -mb-4 text-end text-sm">
          {t({
            description:
              "What a school's results are counted by: the questions its students got right.",
            message: "Questions right",
          })}
        </p>
      )}
      <DraftQuestions
        making={making}
        questions={questions}
        renderEnd={(question) => (
          <>
            <ShareRight share={shares[question.id]} />
            {isGiven && mayChange && !question.fixedAt && (
              <KeyButton classes={countWrong(question.id)} onOpen={() => setFixing(question)} />
            )}
          </>
        )}
        renderMark={({ isAgain }) => !isGiven && isAgain && <AgainMark />}
        skillNames={test.skillNames}
      />
      {isAdding && making && (
        <AddQuestion
          hasLessons={test.hasLessons}
          isHeard={test.isHeard}
          making={making}
          onClose={() => setIsAdding(false)}
        />
      )}
      {fixing && (
        <KeySheet
          action={t("Give everyone the point")}
          onClose={() => setFixing(null)}
          onKeep={
            countWrong(fixing.id) > 0
              ? () => keepRoundKeyAction({ questionId: fixing.id, roundTestId: id })
              : undefined
          }
          question={fixing}
          send={({ right }) => fixRoundKeyAction({ questionId: fixing.id, right, roundTestId: id })}
        />
      )}
    </PlaceChildPage>
  );
}
