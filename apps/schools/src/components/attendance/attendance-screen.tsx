"use client";

import { getRollPath } from "@/lib/school-paths";
import { usePhoneRoll } from "@/offline/use-phone-rolls";
import { listMarks, saveRoll } from "@/offline/waiting-rolls";
import { type Roll } from "@zoonk/core/schools/attendance/see-roll";
import { readName } from "@zoonk/core/schools/places/read-name";
import { PageTab, PageTabs } from "@zoonk/learn/_components/page-tabs";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { formatClockTime, formatIsoDate } from "@zoonk/utils/date-format";
import { useExtracted } from "next-intl";
import dynamic from "next/dynamic";
import { useState } from "react";
import { FaceGrid } from "../class/face-grid";
import { AttendanceBar, CardsBar } from "./attendance-bar";
import { AttendanceFace } from "./attendance-face";
import { ClassAlerts } from "./class-alerts";
import { FoundStudents } from "./found-students";
import { MissingReadout } from "./missing-readout";
import { RollActions } from "./roll-actions";
import {
  NO_TAPS,
  type RollCode,
  type RollMarks,
  type RollTaps,
  countHere,
  findCode,
  putTaps,
  tapTo,
} from "./roll-marks";
import { SavedOnPhone } from "./saved-on-phone";
import { useRollCards } from "./use-roll-cards";

const LazyRollCamera = dynamic(() => import("./roll-camera"));

function toMap(marks: readonly { code: string; enrollmentId: string }[]): RollMarks {
  return new Map(marks.map(({ code, enrollmentId }) => [enrollmentId, code]));
}

function toList(marks: RollMarks) {
  return [...marks].map(([enrollmentId, code]) => ({ code, enrollmentId }));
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

/** Under a tap the school hears what the screen said then, so it can ask when somebody said otherwise since. */
function toSeen({
  base: { marks, seen, waiting },
  taps,
}: {
  base: ReturnType<typeof useRollBase>;
  taps: RollTaps;
}) {
  return waiting ? seen : { ...seen, marks: toList(putTaps({ as: "was", marks, taps })) };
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

/** Which class it is, on what day and, where it has one, at what time. */
function useRollPlace({ every, languages }: Pick<Roll, "every" | "languages">) {
  const locale = useAppLocale();
  const nameOfSlot = useSlotName({ every, languages });

  return ({ className, day, slot, slots, today }: Roll) =>
    [
      className,
      formatIsoDate({ isoDate: day, locale, today, weekday: true }),
      slots.length === 1 && slot && every === "lesson" && nameOfSlot(slot),
    ]
      .filter(Boolean)
      .join(" · ");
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
  const namePlace = useRollPlace(roll);
  const base = useRollBase(roll);
  const [taps, setTaps] = useState(NO_TAPS);
  const [pickedId, setPickedId] = useState<string | null>(null);

  const { canChange, className, codes, day, isOpen, languages, slot, slots, students } = roll;

  const mayTake = isOpen && canChange;
  const cards = useRollCards(roll);
  const marks = cards.mark(putTaps({ as: "now", marks: base.marks, taps }));
  const codeOf = (id: string) => codes.find(({ key }) => key === marks.get(id)) ?? null;
  const picked = students.find(({ enrollmentId }) => enrollmentId === pickedId);
  const here = countHere({ codes, marks, of: students.length });

  const change = (next: RollMarks) => setTaps(tapTo({ marks: base.marks, next, taps }));

  const mark = (id: string, code: RollCode | null) => {
    const next = new Map(marks);

    if (code) {
      next.set(id, code.key);
    } else {
      next.delete(id);
    }

    change(next);
    setPickedId(code && id);
  };

  const openCards = () => {
    setPickedId(null);
    cards.open();
  };

  /** The faces then say who's missing, to be put right with a tap before "Done". */
  const keepCards = () => {
    change(marks);
    cards.close();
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
        marks: toList(marks),
        seen: toSeen({ base, taps }),
        slot: slot.slot,
        takenAt: new Date().toISOString(),
      },
      key: crypto.randomUUID(),
      languages,
      names: Object.fromEntries(
        students.map(({ enrollmentId, name }) => [enrollmentId, name.kept]),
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

    setTaps(NO_TAPS);
    setPickedId(null);
    onDone();
  };

  return (
    <PlaceChildPage
      actions={
        <RollActions
          isKept={isKept}
          onCards={mayTake && roll.hasCards && !cards.seen ? openCards : null}
          roll={roll}
        />
      }
      back={back}
      bar={
        mayTake &&
        (cards.seen ? (
          <CardsBar onCancel={cards.close} onDone={keepCards} />
        ) : (
          <AttendanceBar
            code={picked ? codeOf(picked.enrollmentId) : null}
            isFull={marks.size === 0}
            isTaken={base.isTaken}
            onDone={finish}
            onPick={(code) => picked && mark(picked.enrollmentId, code)}
            picked={picked ?? null}
            roll={roll}
          />
        ))
      }
      className="gap-5"
      readout={isOpen && <MissingReadout missing={students.length - here} of={students.length} />}
      subtitle={namePlace(roll)}
      title={t("Who’s missing?")}
    >
      {slots.length > 1 && <RollSlots roll={roll} />}
      {base.waiting?.tried && <SavedOnPhone />}
      {cards.seen && <LazyRollCamera onSeen={cards.see} seen={cards.seen} students={students} />}
      <FoundStudents
        students={students.filter(({ enrollmentId, found }) => {
          const meaning = codeOf(enrollmentId)?.meaning;
          return found?.words && meaning && meaning !== "late" && meaning !== "present";
        })}
      />
      {isOpen && <ClassAlerts students={students} />}
      {isOpen ? (
        <FaceGrid label={t("Who’s missing?")}>
          {students.map((student) => {
            const code = codeOf(student.enrollmentId);

            return (
              <AttendanceFace
                code={code}
                disabled={!canChange || cards.seen !== null}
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
