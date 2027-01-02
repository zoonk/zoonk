"use client";

import { DetailRow } from "@/components/app/detail-row";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { GraduationCapIcon, MonitorIcon, SunMediumIcon, TypeIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type ClassView } from "./class-setup-view";
import {
  GradesSheet,
  NameSheet,
  RoomSheet,
  ShiftSheet,
  useRoomNames,
  useShiftNames,
} from "./class-sheets";

const SHEETS = { grades: GradesSheet, name: NameSheet, room: RoomSheet, shift: ShiftSheet };

/** The class itself: what it's called, who's in which grade, when and where. */
export function ClassFacts({ schoolClass }: { schoolClass: ClassView }) {
  const t = useExtracted();
  const rooms = useRoomNames();
  const shifts = useShiftNames();
  const [open, setOpen] = useState<keyof typeof SHEETS | null>(null);
  const Sheet = open && SHEETS[open];
  const { gradeKeys, grades, isAlone, name, room, shift } = schoolClass;
  const unsaid = t({ description: "A setting nobody filled in yet.", message: "Not set" });

  const roomText =
    room.has?.length === 0
      ? t({
          description: "What a classroom has: nothing but a board to write on.",
          message: "Only a board",
        })
      : (room.has?.map((thing) => rooms[thing]).join(", ") ?? unsaid);

  return (
    <>
      <ListGroup>
        <DetailRow
          icon={TypeIcon}
          label={t({
            description: "[item-name] What a school, a class, a subject or a role is called.",
            id: "itemName",
            message: "Name",
          })}
          onOpen={() => setOpen("name")}
          value={name}
        />
        {grades.length > 1 && (
          <DetailRow
            icon={GraduationCapIcon}
            label={t("Grade")}
            onOpen={() => setOpen("grades")}
            value={grades
              .filter(({ key }) => gradeKeys.includes(key))
              .map((grade) => grade.name)
              .join(", ")}
          />
        )}
        {!isAlone && (
          <DetailRow
            icon={SunMediumIcon}
            label={t("When they’re at school")}
            onOpen={() => setOpen("shift")}
            value={shift ? shifts[shift] : unsaid}
          />
        )}
        <DetailRow
          icon={MonitorIcon}
          label={t("What the room has")}
          onOpen={() => setOpen("room")}
          value={roomText}
        />
      </ListGroup>
      {Sheet && <Sheet onClose={() => setOpen(null)} schoolClass={schoolClass} />}
    </>
  );
}
