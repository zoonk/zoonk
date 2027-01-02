"use client";

import { usePhoneRolls } from "@/offline/use-phone-rolls";
import { type WaitingRoll, answerRoll } from "@/offline/waiting-rolls";
import { getLessonTime } from "@zoonk/core/schools/attendance/roll-slots";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Button } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { formatClockTime, formatIsoDate } from "@zoonk/utils/date-format";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { findCode } from "./roll-marks";
import { useCodeName } from "./use-code-name";

type Marks = WaitingRoll["input"]["marks"];

/** One child to say something about, and what can be said. Null is here. */
type Question = {
  answers: readonly { by: string | null; code: string | null; key: string }[];
  enrollmentId: string;
  title: string;
};

function codeIn(marks: Marks, id: string): string | null {
  return marks.find(({ enrollmentId }) => enrollmentId === id)?.code ?? null;
}

/** One child at a time, as large as the question deserves. The last answer saves them all. */
function Questions({
  line,
  onAnswered,
  questions,
  roll: { codes, languages },
}: {
  line: string;
  onAnswered: (said: ReadonlyMap<string, string | null>) => void;
  questions: readonly Question[];
  roll: WaitingRoll;
}) {
  const t = useExtracted();
  const nameOf = useCodeName(languages);
  const [said, setSaid] = useState<ReadonlyMap<string, string | null>>(new Map());
  const question = questions[said.size];

  if (!question) {
    return null;
  }

  const answer = (code: string | null) => {
    const next = new Map([...said, [question.enrollmentId, code]]);

    if (next.size === questions.length) {
      onAnswered(next);
    } else {
      setSaid(next);
    }
  };

  return (
    <>
      <SheetHeader>
        <DrawerTitle className="text-2xl font-semibold tracking-tight text-balance">
          {question.title}
        </DrawerTitle>
        <DrawerDescription>{line}</DrawerDescription>
      </SheetHeader>
      <DrawerContent className="flex flex-col gap-4 pt-3" key={question.enrollmentId}>
        <div className="grid grid-cols-2 gap-3">
          {question.answers.map(({ by, code, key }) => (
            <div className="flex flex-col items-center gap-2" key={key}>
              <Button
                aria-describedby={by ? `${question.enrollmentId}-${key}` : undefined}
                className="h-14 w-full text-lg"
                onClick={() => answer(code)}
                size="xl"
                variant="outline"
              >
                {nameOf(codes.find((one) => one.key === code) ?? null)}
              </Button>
              {by && (
                <span
                  className="text-muted-foreground text-sm"
                  id={`${question.enrollmentId}-${key}`}
                >
                  {by}
                </span>
              )}
            </div>
          ))}
        </div>
        {questions.length > 1 && (
          <p className="text-muted-foreground text-center text-sm tabular-nums">
            {t({
              description: "Which one of several is on the screen, such as 1 of 3.",
              message: "{current, number} of {of, number}",
              values: { current: said.size + 1, of: questions.length },
            })}
          </p>
        )}
      </DrawerContent>
    </>
  );
}

/** Two people took attendance of one class and say different things of a child. Those they agree on never show. */
function Choice({
  roll,
  theirs,
}: {
  roll: WaitingRoll;
  theirs: NonNullable<WaitingRoll["theirs"]>;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const { className, input, names } = roll;

  const different = Object.keys(names).filter(
    (id) => codeIn(input.marks, id) !== codeIn(theirs.marks, id),
  );

  const time = getLessonTime(input.slot);

  const values = {
    className,
    name: theirs.takenBy ?? t("Someone else"),
    when: [
      // A phone keeps it for two days, so the day's name is enough.
      formatIsoDate({ isoDate: input.day, locale, role: "weekday", today: input.day }),
      time && formatClockTime({ locale, time }),
    ]
      .filter(Boolean)
      .join(" "),
  };

  const settle = (said: ReadonlyMap<string, string | null>) => {
    const mine = Object.keys(names).flatMap((enrollmentId) => {
      const code = said.has(enrollmentId)
        ? said.get(enrollmentId)
        : codeIn(input.marks, enrollmentId);

      return code ? [{ code, enrollmentId }] : [];
    });

    // Someone this phone never showed stays as they said.
    const others = theirs.marks.filter(({ enrollmentId }) => !(enrollmentId in names));
    void answerRoll(roll, [...mine, ...others]);
  };

  return (
    <Questions
      line={t({
        description:
          "Why a teacher is asked whether a student was in class: somebody else took attendance too and said something else. {when} is a day and a time, such as Thursday 8:20.",
        message: "You and {name} both took {className}’s attendance on {when}",
        values,
      })}
      onAnswered={settle}
      questions={different.map((id) => ({
        answers: [
          { by: t("You"), code: codeIn(input.marks, id), key: "mine" },
          { by: values.name, code: codeIn(theirs.marks, id), key: "theirs" },
        ],
        enrollmentId: id,
        title: t({
          description: "Asks a teacher whether a student was in class.",
          message: "Was {name} here?",
          values: { name: names[id] ?? "" },
        }),
      }))}
      roll={roll}
    />
  );
}

/** Children the class has and this phone's attendance says nothing about. */
function Unseen({ roll }: { roll: WaitingRoll }) {
  const t = useExtracted();
  const { className, codes, input, unseen } = roll;
  const away = findCode(codes, "unexcused")?.key ?? null;

  const settle = (said: ReadonlyMap<string, string | null>) =>
    void answerRoll(roll, [
      ...input.marks,
      ...[...said].flatMap(([enrollmentId, code]) => (code ? [{ code, enrollmentId }] : [])),
    ]);

  return (
    <Questions
      line={t({
        description:
          "Why a teacher is asked about a student: they weren't on the list when attendance was taken.",
        message: "They weren’t on your list for {className}",
        values: { className },
      })}
      onAnswered={settle}
      questions={unseen.map(({ enrollmentId, name }) => ({
        answers: [
          { by: null, code: away, key: "away" },
          { by: null, code: null, key: "here" },
        ],
        enrollmentId,
        title: t({
          description: "Asks a teacher whether a student is in class now.",
          message: "Is {name} here?",
          values: { name },
        }),
      }))}
      roll={roll}
    />
  );
}

/** What this phone's attendance needs its teacher for. Closed, the school keeps what it has, and it's asked again. */
export function WhichIsRight() {
  const { waiting } = usePhoneRolls();
  const [later, setLater] = useState<readonly string[]>([]);

  const roll = waiting.find(
    ({ key, theirs, unseen }) => (theirs !== null || unseen.length > 0) && !later.includes(key),
  );

  return (
    <Drawer
      onOpenChange={(open) => !open && roll && setLater([...later, roll.key])}
      open={Boolean(roll)}
    >
      <DrawerPopup>
        {roll?.theirs && <Choice key={roll.key} roll={roll} theirs={roll.theirs} />}
        {roll && roll.unseen.length > 0 && <Unseen key={`${roll.key}-unseen`} roll={roll} />}
      </DrawerPopup>
    </Drawer>
  );
}
