"use client";

import { type RollFrom } from "@/lib/school-paths";
import { usePhoneRoll } from "@/offline/use-phone-rolls";
import { listMarks, saveRoll } from "@/offline/waiting-rolls";
import { type Roll } from "@zoonk/core/schools/attendance/see-roll";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { WifiOffIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import dynamic from "next/dynamic";
import { useState } from "react";
import { FaceGrid } from "../look/face-grid";
import { getKindPicture } from "../look/kind-stickers";
import { SchoolCover } from "../look/school-cover";
import { AttendanceBar, CardsBar } from "./attendance-bar";
import { AttendanceFace } from "./attendance-face";
import { AwayReadout } from "./away-readout";
import { FoundStudents } from "./found-students";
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

/** Whose attendance it is, and what it can't say: a child's health with no signal, or who's here while nobody asked. */
function RollNote({
  called,
  isKept,
  isUnasked,
}: {
  /** The class, where the way back doesn't say it. */
  called: string | null;
  isKept: boolean;
  /** Read by somebody who can't take it, who'd see a class where everybody came. */
  isUnasked: boolean;
}) {
  const t = useExtracted();

  return (
    <>
      {called && <span className="block">{called}</span>}
      {isKept && (
        <span className="text-warning-text flex items-center gap-1.5 font-medium">
          <WifiOffIcon aria-hidden="true" className="size-4 shrink-0" />
          {t({
            description:
              "On a teacher's attendance with no signal: what everyone must know about a child, such as an allergy, can't be shown.",
            message: "Health alerts need the internet",
          })}
        </span>
      )}
      {!isKept && isUnasked && t("Not taken yet")}
    </>
  );
}

/** Everybody of the class: a press says who's away, and another that they're here. */
function ClassFaces({
  codeOf,
  disabled,
  onMark,
  roll: { codes, languages, students },
}: {
  codeOf: (enrollmentId: string) => RollCode | null;
  disabled: boolean;
  onMark: (enrollmentId: string, code: RollCode | null) => void;
  roll: Roll;
}) {
  const t = useExtracted();
  const away = findCode(codes, "unexcused") ?? codes[0] ?? null;

  return (
    <FaceGrid hasNotes={students.some(({ alerts }) => alerts.length > 0)} label={t("Who’s away?")}>
      {students.map((student) => {
        const code = codeOf(student.enrollmentId);

        return (
          <AttendanceFace
            code={code}
            disabled={disabled}
            key={student.enrollmentId}
            languages={languages}
            onPress={() => onMark(student.enrollmentId, code ? null : away)}
            student={student}
          />
        );
      })}
    </FaceGrid>
  );
}

/**
 * Everyone starts here, and a tap says who isn't. Nothing counts until "Done", which this phone keeps
 * first and then sends.
 */
export function AttendanceScreen({
  back,
  from = "today",
  isKept = false,
  onDone,
  roll,
}: {
  back: { href: string; label: string };
  from?: RollFrom;
  /** Drawn from what this phone kept, so only today is there. */
  isKept?: boolean;
  onDone: () => void;
  roll: Roll;
}) {
  const t = useExtracted();
  const base = useRollBase(roll);
  const [taps, setTaps] = useState(NO_TAPS);
  const [pickedId, setPickedId] = useState<string | null>(null);

  const { canChange, className, codes, day, isOpen, languages, slot, students } = roll;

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
          from={from}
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
            isKeptHere={base.waiting?.tried === true}
            onDone={finish}
            onPick={(code) => picked && mark(picked.enrollmentId, code)}
            picked={picked ?? null}
            roll={roll}
          />
        ))
      }
      className="gap-5"
      readout={isOpen && <AwayReadout away={students.length - here} of={students.length} />}
      subtitle={
        <RollNote
          called={from === "today" ? className : null}
          isKept={isKept}
          isUnasked={isOpen && !canChange && !base.isTaken}
        />
      }
      title={isOpen ? t("Who’s away?") : t("Attendance")}
    >
      {cards.seen && <LazyRollCamera onSeen={cards.see} seen={cards.seen} students={students} />}
      <FoundStudents
        students={students.filter(({ enrollmentId, found }) => {
          const meaning = codeOf(enrollmentId)?.meaning;
          return found?.words && meaning && meaning !== "late" && meaning !== "present";
        })}
      />
      {isOpen ? (
        <ClassFaces
          codeOf={codeOf}
          disabled={!canChange || cards.seen !== null}
          onMark={mark}
          roll={roll}
        />
      ) : (
        <CoverShelf>
          <SchoolCover
            ground="calm"
            picture={getKindPicture("nothing")}
            title={t("No class this day")}
          />
        </CoverShelf>
      )}
    </PlaceChildPage>
  );
}
