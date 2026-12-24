"use client";

import { getRollPath } from "@/lib/school-paths";
import { usePhoneRoll } from "@/offline/use-phone-rolls";
import { listMarks, saveRoll } from "@/offline/waiting-rolls";
import { type Roll } from "@zoonk/core/schools/attendance/see-roll";
import { readName } from "@zoonk/core/schools/places/read-name";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { PageTab, PageTabs } from "@zoonk/learn/_components/page-tabs";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { formatClockTime } from "@zoonk/utils/date-format";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { FaceGrid } from "../class/face-grid";
import { AttendanceDay } from "./attendance-day";
import { AttendanceFace } from "./attendance-face";
import { FoundStudents } from "./found-students";
import { PickedStudent } from "./picked-student";
import { type RollCode, type RollMarks, countHere, findCode } from "./roll-marks";
import { SavedOnPhone } from "./saved-on-phone";

function toMap(marks: readonly { code: string; enrollmentId: string }[]): RollMarks {
  return new Map(marks.map(({ code, enrollmentId }) => [enrollmentId, code]));
}

/** What this phone last said about the class, or what the page was drawn with. */
function useRollBase(roll: Roll) {
  const { classId, day, revision, slot, students } = roll;
  const shown = students.map(({ enrollmentId }) => enrollmentId);
  const { settled, waiting } = usePhoneRoll({ classId, day, revision, slot: slot?.slot ?? null });

  if (waiting) {
    return {
      isTaken: true,
      marks: toMap(waiting.input.marks),
      seen: { ...waiting.input.seen, students: shown },
      waiting,
    };
  }

  if (settled) {
    return {
      isTaken: true,
      marks: toMap(settled.marks),
      seen: { marks: settled.marks, revision: settled.revision, students: shown },
      waiting: null,
    };
  }

  const marks = listMarks(roll);
  const isTaken = revision > 0;

  return {
    isTaken,
    marks: toMap(marks),
    seen: { marks, revision, students: shown },
    waiting: null,
  };
}

function useSlotName({ every, languages }: Pick<Roll, "every" | "languages">) {
  const t = useExtracted();
  const locale = useAppLocale();

  return ({ slot, starts, subjectName }: Roll["slots"][number]) => {
    if (every === "session") {
      return [t("Morning"), t("Afternoon"), t("Evening")][slot - 1] ?? String(slot);
    }

    return [
      starts && formatClockTime({ locale, time: starts }),
      subjectName && readName({ language: locale, languages, name: subjectName }),
    ]
      .filter(Boolean)
      .join(" ");
  };
}

function RollSlots({ roll }: { roll: Roll }) {
  const nameOf = useSlotName(roll);
  const { classId, className, day, slot, slots } = roll;

  return (
    <PageTabs label={className}>
      {slots.map((one) => (
        <PageTab
          current={one.slot === slot?.slot}
          href={getRollPath({ classId, day, slot: one.slot })}
          key={one.slot}
        >
          {nameOf(one)}
          {one.isTaken && <DoneMark />}
        </PageTab>
      ))}
    </PageTabs>
  );
}

function AttendanceBar({
  code,
  isFull,
  isTaken,
  onDone,
  onPick,
  picked,
  roll: { codes, languages },
}: {
  code: RollCode | null;
  isFull: boolean;
  /** Somebody said "Done" before, so no marks means everyone was here. */
  isTaken: boolean;
  onDone: () => void;
  onPick: (code: RollCode) => void;
  /** Whoever was tapped last, unless a second tap brought them back. */
  picked: Roll["students"][number] | null;
  roll: Roll;
}) {
  const t = useExtracted();

  return (
    <BottomBar>
      <BottomBarActions>
        <span className="flex min-h-10 w-full min-w-0 items-center gap-2 lg:me-auto lg:w-auto lg:flex-1">
          {picked && (
            <PickedStudent
              code={code}
              codes={codes}
              key={picked.enrollmentId}
              languages={languages}
              onPick={onPick}
              student={picked}
            />
          )}
          {!picked && (isFull || !isTaken) && (
            <span className="text-muted-foreground text-sm">
              {isTaken ? t("Everyone’s here") : t("Not taken yet")}
            </span>
          )}
        </span>
        <EnterButton className="w-full lg:w-auto" onClick={onDone} size="lg">
          {t({
            description: "[button] Ends what a person was doing and closes it.",
            message: "Done",
          })}
        </EnterButton>
      </BottomBarActions>
    </BottomBar>
  );
}

function HereReadout({ here, of }: { here: number; of: number }) {
  const t = useExtracted();

  return (
    <span aria-live="polite" className="shrink-0">
      <BigQuantity>
        {t({
          description: "How many students are here, of how many in the class.",
          message: "{here, number} of {of, number}",
          values: { here, of },
        })}
      </BigQuantity>
    </span>
  );
}

/**
 * Everyone starts here, and a tap says who isn't. Nothing counts until "Done", which this phone keeps
 * first and then sends.
 */
export function AttendanceScreen({
  back,
  isKept = false,
  onDone,
  roll,
}: {
  back: { href: string; label: string };
  /** Drawn from what this phone kept, so only today is there. */
  isKept?: boolean;
  onDone: () => void;
  roll: Roll;
}) {
  const t = useExtracted();
  const nameOfSlot = useSlotName(roll);
  const base = useRollBase(roll);
  const [edits, setEdits] = useState<RollMarks | null>(null);
  const [pickedId, setPickedId] = useState<string | null>(null);

  const { canChange, className, codes, day, isOpen, languages, slot, slots, students, today } =
    roll;

  const marks = edits ?? base.marks;
  const codeOf = (id: string) => codes.find(({ key }) => key === marks.get(id)) ?? null;
  const picked = students.find(({ enrollmentId }) => enrollmentId === pickedId);
  const here = countHere({ codes, marks, of: students.length });

  const mark = (id: string, code: RollCode | null) => {
    const next = new Map(marks);

    if (code) {
      next.set(id, code.key);
    } else {
      next.delete(id);
    }

    setEdits(next);
    setPickedId(code && id);
  };

  const finish = () => {
    if (!slot) {
      return;
    }

    void saveRoll({
      className,
      codes,
      here,
      input: {
        by: roll.seenBy,
        classId: roll.classId,
        classSubjectId: slot.classSubjectId,
        day,
        marks: [...marks].map(([enrollmentId, code]) => ({ code, enrollmentId })),
        seen: base.seen,
        slot: slot.slot,
        takenAt: new Date().toISOString(),
      },
      key: crypto.randomUUID(),
      languages,
      names: Object.fromEntries(
        students.map(({ enrollmentId, name }) => [enrollmentId, name.short]),
      ),
      of: students.length,
      theirs: null,
      tried: false,
      unseen: [],
    }).then((refused) => {
      refused.forEach((name) => {
        showErrorToast(t("{name}’s attendance couldn’t be saved. Take it again.", { name }));
      });
    });

    setEdits(null);
    setPickedId(null);
    onDone();
  };

  const place = [
    className,
    slots.length === 1 && slot && roll.every === "lesson" && nameOfSlot(slot),
  ].filter(Boolean);

  return (
    <PlaceChildPage
      actions={
        !isKept && (
          <AttendanceDay
            classId={roll.classId}
            day={day}
            today={today}
            yearStarts={roll.yearStarts}
          />
        )
      }
      back={back}
      bar={
        isOpen &&
        canChange && (
          <AttendanceBar
            code={picked ? codeOf(picked.enrollmentId) : null}
            isFull={marks.size === 0}
            isTaken={base.isTaken}
            onDone={finish}
            onPick={(code) => picked && mark(picked.enrollmentId, code)}
            picked={picked ?? null}
            roll={roll}
          />
        )
      }
      className="gap-5"
      readout={isOpen && <HereReadout here={here} of={students.length} />}
      subtitle={place.join(" · ")}
      title={t("Who’s missing?")}
    >
      {slots.length > 1 && <RollSlots roll={roll} />}
      {base.waiting?.tried && <SavedOnPhone />}
      <FoundStudents
        students={students.filter(({ enrollmentId, found }) => {
          const meaning = codeOf(enrollmentId)?.meaning;
          return found?.words && meaning && meaning !== "late" && meaning !== "present";
        })}
      />
      {isOpen ? (
        <FaceGrid label={t("Who’s missing?")}>
          {students.map((student) => {
            const code = codeOf(student.enrollmentId);

            return (
              <AttendanceFace
                code={code}
                disabled={!canChange}
                key={student.enrollmentId}
                languages={languages}
                onPress={() =>
                  mark(
                    student.enrollmentId,
                    code ? null : (findCode(codes, "unexcused") ?? codes[0] ?? null),
                  )
                }
                student={student}
              />
            );
          })}
        </FaceGrid>
      ) : (
        <p className="text-muted-foreground text-sm">{t("No class this day")}</p>
      )}
    </PlaceChildPage>
  );
}
