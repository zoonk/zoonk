"use client";

import { type Roll } from "@zoonk/core/schools/attendance/see-roll";
import { CheckIcon, ClockIcon, HouseIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { FaceTile } from "../look/face-grid";
import { type TileTone } from "../look/student-tile";
import { type RollCode } from "./roll-marks";
import { useCodeName } from "./use-code-name";

type Student = Roll["students"][number];

function getTone(meaning: RollCode["meaning"] | undefined): TileTone {
  if (!meaning || meaning === "present") {
    return "plain";
  }

  return meaning === "late" ? "outline" : "solid";
}

function getMark({
  isFound,
  isLate,
  isTold,
}: Record<"isFound" | "isLate" | "isTold", boolean>): React.ReactNode {
  if (isLate) {
    return <ClockIcon aria-hidden="true" />;
  }

  if (isFound) {
    return <CheckIcon aria-hidden="true" />;
  }

  return isTold && <HouseIcon aria-hidden="true" />;
}

export function AttendanceFace({
  code,
  disabled,
  languages,
  onPress,
  student: { alerts, enrollmentId, found, name, personId, told },
}: {
  code: RollCode | null;
  disabled: boolean;
  languages: string[];
  onPress: () => void;
  student: Student;
}) {
  const t = useExtracted();
  const nameOf = useCodeName(languages);
  const isLate = code?.meaning === "late";
  const isAway = Boolean(code) && !isLate && code?.meaning !== "present";

  const note = [
    code && nameOf(code),
    isAway &&
      found &&
      t({
        description: "[status] A missing child was found somewhere at school.",
        id: "childWasFound",
        message: "Found",
      }),
    told &&
      (told.comesLater
        ? t({ description: "A family said their child comes later.", message: "Coming later" })
        : t({
            description: "Said by a screen reader after a student's name in the attendance list.",
            message: "their family told the school",
          })),
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <FaceTile
      alerts={alerts}
      checked={isAway}
      disabled={disabled}
      id={enrollmentId}
      mark={getMark({ isFound: isAway && Boolean(found), isLate, isTold: Boolean(told) })}
      name={name}
      note={note}
      onPress={onPress}
      personId={personId}
      tone={getTone(code?.meaning)}
    />
  );
}
