"use client";

import { type Roll } from "@zoonk/core/schools/attendance/see-roll";
import { readName } from "@zoonk/core/schools/places/read-name";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { CircleAlertIcon, ClockIcon, MessageCircleIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { FaceTile, type FaceTone } from "../class/face-grid";
import { type RollCode } from "./roll-marks";

type Student = Roll["students"][number];

function getTone(meaning: RollCode["meaning"] | undefined): FaceTone {
  if (!meaning || meaning === "present") {
    return "plain";
  }

  return meaning === "late" ? "outline" : "solid";
}

export function AttendanceFace({
  code,
  disabled,
  languages,
  onPress,
  student: { alerts, enrollmentId, name, told },
}: {
  code: RollCode | null;
  disabled: boolean;
  languages: string[];
  onPress: () => void;
  student: Student;
}) {
  const t = useExtracted();
  const language = useAppLocale();
  const isLate = code?.meaning === "late";

  const note = [
    code && readName({ language, languages, name: code.label }),
    told &&
      t({
        description: "Said by a screen reader after a student's name in the attendance list.",
        message: "their family told the school",
      }),
    ...alerts,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <FaceTile
      checked={Boolean(code) && !isLate && code?.meaning !== "present"}
      disabled={disabled}
      id={enrollmentId}
      initials={name.initials}
      mark={
        isLate ? <ClockIcon aria-hidden="true" /> : told && <MessageCircleIcon aria-hidden="true" />
      }
      name={name}
      note={note}
      onPress={onPress}
      tone={getTone(code?.meaning)}
      warning={alerts.length > 0 && <CircleAlertIcon aria-hidden="true" />}
    />
  );
}
