"use client";

import { bookTogetherAction } from "@/lib/family-actions";
import { getTalkPath } from "@/lib/family-paths";
import { askMessage } from "@/lib/message-requests";
import { showSchoolMoment } from "@/lib/school-clock";
import { useChange } from "@/lib/use-change";
import { type FamilyQuestion } from "@zoonk/core/schools/families/list-children";
import { type listMeetingsTogether } from "@zoonk/core/schools/meetings/book-meeting";
import { type answerMessage } from "@zoonk/core/schools/messages/answer-message";
import { FaceStack } from "@zoonk/learn/_components/person-face";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { LearnLink } from "@zoonk/learn/learn-link";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { cn } from "@zoonk/ui/lib/utils";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { type z } from "zod";
import { Pager } from "../look/pager";
import { ON_COVER_CLASS } from "../look/school-cover";
import { AnswerButtons } from "./answer-buttons";
import { QuestionPanel, splitQuestion } from "./question-panel";
import { type ShownSchool } from "./school-line";

type Pick = z.output<typeof listMeetingsTogether.output>[number];

/** One question as Today asks it: whose child's teacher asks, and which school it's from. */
export type AskedQuestion = FamilyQuestion & {
  /** The child's teacher asks, and not somebody else who works there. */
  isTeacher: boolean;
  school: ShownSchool | undefined;
};

type Asked =
  | { key: string; picks: readonly Pick[]; school: ShownSchool | undefined }
  | { key: string; question: AskedQuestion };

/** More than this and the answers read better on the message's own page. */
const MOST_HERE = 3;
/** Nobody agrees to words they haven't seen: a longer message is answered on its own page. */
const MOST_WORDS_HERE = 240;

/** "Grace Lin, Ava's teacher", from the family's side. */
function useAsker() {
  const t = useExtracted();

  return ({ children, from, isTeacher, school }: AskedQuestion): string => {
    const [child] = children;

    if (!from) {
      return school?.name ?? "";
    }

    if (!child || children.length > 1) {
      return from.name;
    }

    return isTeacher
      ? t({
          description:
            "Who asks a family something: {name} is the teacher and {child} what the family calls their child.",
          message: "{name}, {child}’s teacher",
          values: { child: child.name, name: from.name },
        })
      : t({
          description:
            "Who asks a family something: {name} works at the school, and it's about {child}.",
          message: "{name}, about {child}",
          values: { child: child.name, name: from.name },
        });
  };
}

function Question({
  chosen,
  onChosen,
  pager,
  question,
}: {
  chosen: string | null;
  onChosen: (choice: string | null) => void;
  pager: React.ReactNode;
  question: AskedQuestion;
}) {
  const t = useExtracted();
  const router = useRouter();
  const nameAsker = useAsker();
  const [busy, setBusy] = useState<string | null>(null);
  const [isAnswering, startAnswer] = useTransition();
  const { answer: openIt, choices, deliveryId, from, kind, language, school, words } = question;
  const { more, question: asked } = splitQuestion(question);
  const said = choices.find(({ key }) => key === chosen);

  const isAnsweredHere =
    choices.length > 0 && choices.length <= MOST_HERE && words.length <= MOST_WORDS_HERE;

  const answer = (choice: string) => {
    setBusy(choice);

    startAnswer(async () => {
      const { data: saved } = await safeAsync(() =>
        askMessage<typeof answerMessage>(
          "answerMessage",
          { deliveryId },
          { choice, words: null },
          crypto.randomUUID(),
        ),
      );

      if (saved?.status !== "ready") {
        showErrorToast(t("That didn’t get through. Try again."));
      } else if (saved.data.next === "looking") {
        // What the school does now is on the message's own page.
        router.push(getTalkPath(deliveryId));
      } else {
        onChosen(choice);
      }
    });
  };

  const writeTo = from && (
    <LearnLink
      className="hit-area focus-visible:ring-ring/50 relative rounded-md text-base font-medium outline-none hover:underline focus-visible:ring-[3px]"
      href={getTalkPath(deliveryId)}
    >
      {t({
        description:
          "Under a question from a teacher: opens the message, to write back instead of picking an answer.",
        message: "Write to {name}",
        values: { name: from.name.split(" ")[0] ?? from.name },
      })}
    </LearnLink>
  );

  return (
    <QuestionPanel
      asker={nameAsker(question)}
      from={from}
      ground={kind === "absence" ? "needed" : "asks"}
      heard={isAnsweredHere ? choices.map(({ label }) => label) : []}
      language={language}
      more={more}
      question={asked}
      school={school}
    >
      <div className="flex max-w-xl flex-col gap-4">
        {said && (
          <div className="flex items-center gap-3" role="status">
            <DoneMark className="size-6" />
            <span className="min-w-0 flex-1 text-xl font-semibold tracking-tight wrap-anywhere">
              {t({
                description:
                  "After a parent answered a school's question. {answer} is what they pressed, such as Yes.",
                message: "You said: {answer}",
                values: { answer: said.label },
              })}
            </span>
            <Button edge="end" onClick={() => onChosen(null)} variant="ghost">
              {t({ description: "[button] Answers a question again.", message: "Change" })}
            </Button>
          </div>
        )}
        {!said && isAnsweredHere && (
          <AnswerButtons
            busy={isAnswering ? busy : null}
            choices={choices}
            chosen={null}
            language={language}
            onChoose={answer}
          />
        )}
        {!isAnsweredHere && (
          <LearnLink
            className={cn(
              buttonVariants({ size: "xl", variant: "outline" }),
              ON_COVER_CLASS,
              "self-start text-lg max-sm:w-full",
            )}
            href={getTalkPath(deliveryId)}
          >
            <span lang={language}>{openIt}</span>
          </LearnLink>
        )}
        <div className="flex min-h-9 items-center justify-between gap-4 empty:hidden">
          {writeTo}
          <span className="ms-auto">{pager}</span>
        </div>
      </div>
    </QuestionPanel>
  );
}

/** Every teacher who wants to talk, one after the other on one trip, booked with one press. */
function MeetTogether({
  pager,
  picks,
  school,
}: {
  pager: React.ReactNode;
  picks: readonly Pick[];
  school: ShownSchool | undefined;
}) {
  const t = useExtracted();
  const locale = useAppLocale();

  const { change, pending } = useChange({
    taken: t("Someone just took one of those times. Look again."),
  });

  const ordered = picks.toSorted((a, b) => a.startsAt.localeCompare(b.startsAt));
  const [first, ...rest] = ordered;

  if (!first) {
    return null;
  }

  const question = t({
    description: "Asks a parent to take one time with each teacher, on one day.",
    message: "Meet {count, plural, one {# teacher} other {# teachers}} on {day}?",
    values: {
      count: ordered.length,
      day: showSchoolMoment({
        at: first.startsAt,
        locale,
        role: "sentence",
        timeZone: first.timeZone,
        weekday: true,
      }).day,
    },
  });

  const times = ordered.map((pick) => ({
    ...pick,
    time: showSchoolMoment({ at: pick.startsAt, locale, timeZone: pick.timeZone }).time,
    who: t({
      description:
        "One meeting of several: {teacher} is who it's with, and {child} the child it's about.",
      message: "{teacher}, about {child}",
      values: { child: pick.child, teacher: pick.teacher },
    }),
  }));

  return (
    <QuestionPanel
      asker={school?.name ?? ""}
      from={null}
      heard={times.map(({ time, who }) => `${time}, ${who}`)}
      language={locale}
      question={question}
      school={school}
    >
      <div className="flex max-w-xl flex-col gap-5">
        <FaceStack
          isNamed
          people={ordered.map(({ deliveryId, teacher }) => ({ id: deliveryId, name: teacher }))}
          size={40}
        />
        <ul className="flex flex-col gap-1">
          {times.map(({ deliveryId, time, who }) => (
            <li className="flex min-h-11 items-center gap-5" key={deliveryId}>
              <span className="min-w-20 text-lg font-semibold tabular-nums">{time}</span>
              <span className="text-lg wrap-anywhere">{who}</span>
            </li>
          ))}
        </ul>
        <div className="flex flex-col gap-3">
          <Button
            busy={pending}
            className={cn(ON_COVER_CLASS, "min-h-16 text-lg")}
            onClick={() =>
              change(() =>
                bookTogetherAction({
                  deliveryId: first.deliveryId,
                  others: rest.map(({ deliveryId, slotId }) => ({ deliveryId, slotId })),
                  slotId: first.slotId,
                }),
              )
            }
            size="lg"
            variant="outline"
          >
            {t({
              description: "[button] Takes every suggested time for a family's meetings.",
              message: "Book them all",
            })}
          </Button>
          <LearnLink
            className={cn(
              buttonVariants({ size: "lg", variant: "outline" }),
              ON_COVER_CLASS,
              "min-h-16 text-lg",
            )}
            href={getTalkPath(first.deliveryId)}
          >
            {t({
              description:
                "[button] In place of the times suggested for several meetings: opens the first one, to pick another.",
              message: "Choose other times",
            })}
          </LearnLink>
        </div>
        <span className="ms-auto empty:hidden">{pager}</span>
      </div>
    </QuestionPanel>
  );
}

/**
 * What waits for this family's answer, one at a time, the one about a child who isn't there first. "1 of 2 ›" goes on
 * without answering, and one that was answered stays, to be changed.
 */
export function FamilyQuestions({
  questions,
  together,
}: {
  questions: readonly AskedQuestion[];
  /** By school. */
  together: readonly { picks: readonly Pick[]; school: ShownSchool | undefined }[];
}) {
  const [at, setAt] = useState(0);
  const [said, setSaid] = useState<ReadonlyMap<string, string>>(new Map());

  const asked: Asked[] = [
    ...questions.map((question) => ({ key: question.deliveryId, question })),
    ...together.map(({ picks, school }) => ({
      key: picks.map(({ deliveryId }) => deliveryId).join(" "),
      picks,
      school,
    })),
  ];

  const index = Math.min(at, asked.length - 1);
  const current = asked[index];

  if (!current) {
    return null;
  }

  const pager = (
    <Pager
      current={index + 1}
      of={asked.length}
      open={{ onClick: () => setAt((index + 1) % asked.length) }}
    />
  );

  return "question" in current ? (
    <Question
      chosen={said.get(current.key) ?? null}
      key={current.key}
      onChosen={(choice) =>
        setSaid((earlier) => {
          const next = new Map(earlier);
          return choice === null ? (next.delete(current.key), next) : next.set(current.key, choice);
        })
      }
      pager={pager}
      question={current.question}
    />
  ) : (
    <MeetTogether key={current.key} pager={pager} picks={current.picks} school={current.school} />
  );
}
