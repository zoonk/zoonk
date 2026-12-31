"use client";

import { Face } from "@/components/class/face";
import { decideYearAction } from "@/lib/marks-actions";
import { getPapersPath } from "@/lib/school-paths";
import { useChange } from "@/lib/use-change";
import { type SeenCouncil } from "@zoonk/core/schools/marks/council";
import { type Words } from "@zoonk/core/schools/places/place-words-schema";
import { useFormatShare } from "@zoonk/learn/_utils/percent";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { Input } from "@zoonk/ui/components/input";
import { PrinterIcon, UsersIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { SubjectBars, TeachersSaw } from "./council-evidence";
import { CouncilMinutes } from "./council-minutes";
import { PresentSheet } from "./council-present";
import { PickList } from "./pick-list";

const MAX_WHY = 600;

type Student = SeenCouncil["students"][number];
type Decision = NonNullable<Student["decision"]>["is"];

function nameDecisions(words: Words): Record<Decision, string> {
  return { failed: words.stays, passed: words.passedByCouncil, recovery: words.recovery };
}

/** A reason, then either answer. Neither is ready to press before there is one. */
function DecisionBar({
  canDecide,
  isShared,
  onDecide,
  onWhy,
  other,
  otherLabel,
  passLabel,
  reasonLabel,
  why,
}: {
  canDecide: boolean;
  /** The student may have read it, so what changes goes out to them again. */
  isShared: boolean;
  onDecide: (decision: Decision) => void;
  onWhy: (why: string) => void;
  other: Student["other"];
  otherLabel: string;
  passLabel: string;
  reasonLabel: string;
  why: string;
}) {
  const t = useExtracted();

  return (
    <BottomBar note={isShared && t("Already shared. A change is shared again.")}>
      <BottomBarActions
        secondary={
          <Input
            aria-label={reasonLabel}
            className="lg:me-auto lg:max-w-md"
            maxLength={MAX_WHY}
            onChange={(event) => onWhy(event.target.value)}
            placeholder={t({
              description: "The reason for a decision or a change.",
              message: "Why?",
            })}
            value={why}
          />
        }
        stackSecondary
      >
        <Button
          className="flex-1 self-stretch lg:flex-none"
          disabled={!canDecide}
          onClick={() => onDecide(other)}
          size="xl"
          variant="outline"
        >
          {otherLabel}
        </Button>
        <Button
          className="flex-1 self-stretch lg:flex-none"
          disabled={!canDecide}
          onClick={() => onDecide("passed")}
          size="xl"
          variant="outline"
        >
          {passLabel}
        </Button>
      </BottomBarActions>
    </BottomBar>
  );
}

/** Who it's about, what was decided if it was, and how much they came. */
function StudentHead({
  attendanceLabel,
  decided,
  student: { attendance, name },
}: {
  attendanceLabel: string;
  decided: string | null;
  student: Student;
}) {
  const formatShare = useFormatShare();

  return (
    <div className="flex items-center gap-3.5">
      <Face className="size-11 text-sm" initials={name.initials} />
      <div className="min-w-0">
        <h2 className="truncate text-xl font-semibold tracking-[-0.02em]">{name.full}</h2>
        {decided && <p className="text-muted-foreground text-sm">{decided}</p>}
      </div>
      {attendance !== null && (
        <div className="ms-auto text-end">
          <BigQuantity className="text-3xl">{formatShare(attendance)}</BigQuantity>
          <p className="text-muted-foreground text-xs">{attendanceLabel}</p>
        </div>
      )}
    </div>
  );
}

/** Who was there, and what was decided to print and sign. */
function CouncilActions({
  hasMinutes,
  mayDecide,
  onPick,
  onPrint,
  present,
  presentLabel,
}: {
  hasMinutes: boolean;
  mayDecide: boolean;
  onPick: () => void;
  onPrint: () => void;
  present: number;
  presentLabel: string;
}) {
  const t = useExtracted();

  return (
    <>
      {mayDecide && (
        <Button aria-haspopup="dialog" onClick={onPick} size="bar" variant="outline">
          <UsersIcon aria-hidden="true" data-icon="inline-start" />
          <span className="sr-only">{presentLabel}</span>
          {present}
        </Button>
      )}
      {hasMinutes && (
        <Button
          aria-label={t({
            description: "Prints what a council of teachers decided, to sign.",
            message: "Print the minutes",
          })}
          icon={<PrinterIcon aria-hidden="true" />}
          onClick={onPrint}
          size="icon-bar"
          variant="outline"
        />
      )}
    </>
  );
}

/**
 * The teachers' council, one student at a time with everything in sight. Neither answer is ready to press:
 * passing a child or not always takes a reason, which is kept with who was there.
 */
export function CouncilScreen({
  council,
  words,
}: {
  council: SeenCouncil;
  /** In the reader's language, while the minutes stay in the school's. */
  words: Words;
}) {
  const t = useExtracted();
  const { classId, className, languages, mayDecide, people, students } = council;

  const { change, pending } = useChange({
    notTheirs: t("The grades already say how this year ended."),
    yearShared: t("It was just shared. Open it again."),
  });

  const [currentId, setCurrentId] = useState(
    () => (students.find(({ decision }) => !decision) ?? students[0])?.enrollmentId,
  );

  const [present, setPresent] = useState<string[]>(
    () => students.find(({ decision }) => decision)?.decision?.present ?? [...people],
  );

  const [whyOf, setWhyOf] = useState<Partial<Record<string, string>>>({});
  const [isPicking, setIsPicking] = useState(false);
  const [isPrinting, setIsPrinting] = useState(false);
  const student = students.find(({ enrollmentId }) => enrollmentId === currentId);
  const back = { href: `${getPapersPath(classId)}?show=print` as const, label: className };

  const outcomeWords = nameDecisions(words);

  if (!student) {
    return (
      <PlaceChildPage back={back} title={words.council}>
        <p className="text-muted-foreground text-sm">{t("Nobody needs a decision.")}</p>
      </PlaceChildPage>
    );
  }

  const { decision, enrollmentId, isShared, other } = student;
  const why = whyOf[enrollmentId] ?? decision?.why ?? "";
  const position = students.indexOf(student);

  const decide = (is: Decision) =>
    change(
      () =>
        decideYearAction({
          classId,
          decision: is,
          enrollmentId,
          ...(isShared && { isShared }),
          present,
          why: why.trim(),
        }),
      {
        onDone: () => {
          const next =
            students.find((one, at) => at > position && !one.decision) ??
            students.find((one) => one !== student && !one.decision);

          setCurrentId(next?.enrollmentId ?? enrollmentId);
        },
      },
    );

  return (
    <PlaceChildPage
      actions={
        <CouncilActions
          hasMinutes={students.some((one) => one.decision)}
          mayDecide={mayDecide}
          onPick={() => setIsPicking(true)}
          onPrint={() => setIsPrinting(true)}
          present={present.length}
          presentLabel={words.present}
        />
      }
      back={back}
      bar={
        mayDecide && (
          <DecisionBar
            isShared={isShared}
            canDecide={why.trim() !== "" && present.length > 0 && !pending}
            onDecide={decide}
            onWhy={(value) => setWhyOf((now) => ({ ...now, [enrollmentId]: value }))}
            other={other}
            otherLabel={outcomeWords[other]}
            passLabel={words.passed}
            reasonLabel={words.reason}
            why={why}
          />
        )
      }
      title={words.council}
    >
      <PickList
        current={enrollmentId}
        label={t("Students")}
        onPick={setCurrentId}
        people={students.map((one) => ({
          id: one.enrollmentId,
          isDone: one.decision !== null,
          name: one.name.full,
        }))}
      >
        <StudentHead
          attendanceLabel={words.attendance}
          decided={decision && outcomeWords[decision.is]}
          student={student}
        />
        <SubjectBars languages={languages} student={student} />
        <TeachersSaw languages={languages} student={student} />
        {students.length > 1 && (
          <div className="flex items-center justify-between lg:hidden">
            <span className="text-muted-foreground font-mono text-sm tabular-nums">
              {`${position + 1}/${students.length}`}
            </span>
            <Button
              onClick={() => setCurrentId(students[(position + 1) % students.length]?.enrollmentId)}
              size="lg"
              variant="outline"
            >
              {t({
                description: "[navigation-action] Goes to the next student.",
                id: "nextStudent",
                message: "Next",
              })}
            </Button>
          </div>
        )}
      </PickList>
      {isPicking && (
        <PresentSheet
          onChange={setPresent}
          onClose={() => setIsPicking(false)}
          people={people}
          present={present}
          title={words.present}
        />
      )}
      {isPrinting && (
        <CouncilMinutes
          council={council}
          onDone={() => setIsPrinting(false)}
          outcomeWords={nameDecisions(council.words)}
        />
      )}
    </PlaceChildPage>
  );
}
