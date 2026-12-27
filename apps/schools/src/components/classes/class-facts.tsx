"use client";

import { DetailRow } from "@/components/app/detail-row";
import { setClassTeacherAction } from "@/lib/class-actions";
import { getClassKeysPath } from "@/lib/school-paths";
import { useChange } from "@/lib/use-change";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { SelectRow } from "@zoonk/learn/_components/select-row";
import {
  GraduationCapIcon,
  KeyRoundIcon,
  MonitorIcon,
  SunMediumIcon,
  TypeIcon,
  UserIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type ClassView, type Person } from "./class-setup-view";
import {
  GradesSheet,
  NameSheet,
  RoomSheet,
  ShiftSheet,
  useRoomNames,
  useShiftNames,
} from "./class-sheets";

const NOBODY = "";

/** Who has the class, from everyone who works at the school. */
function TeacherRow({
  icon,
  label,
  none,
  onPick,
  pending,
  taughtBy,
  teacher,
  teachers,
}: {
  icon?: React.ReactNode;
  label: string;
  /** What nobody reads as. */
  none: string;
  onPick: (personId: string | null) => void;
  pending: boolean;
  taughtBy: string;
  teacher: Person | null;
  teachers: readonly Person[];
}) {
  return (
    <SelectRow
      icon={icon}
      label={label}
      onChange={(value) => onPick(value === NOBODY ? null : value)}
      pending={pending}
      shown={taughtBy || none}
      value={teacher?.id ?? NOBODY}
    >
      <option value={NOBODY}>{none}</option>
      {teachers.map(({ id, name }) => (
        <option key={id} value={id}>
          {name}
        </option>
      ))}
    </SelectRow>
  );
}

export function useTeacherWhy(): Partial<Record<string, string>> {
  const t = useExtracted();
  return { notYourself: t("Someone else has to make you this class’s teacher.") };
}

function ClassTeacher({
  schoolClass: { id, taughtBy, teacher },
  teachers,
}: {
  schoolClass: ClassView;
  teachers: readonly Person[];
}) {
  const t = useExtracted();
  const why = useTeacherWhy();
  const { change, pending } = useChange();

  return (
    <TeacherRow
      icon={<UserIcon aria-hidden="true" />}
      label={t({
        description: "The teacher who has a class for everything.",
        message: "Class teacher",
      })}
      none={t({ description: "A class that has no teacher for everything.", message: "Nobody" })}
      onPick={(personId) => change(() => setClassTeacherAction({ classId: id, personId }), { why })}
      pending={pending}
      taughtBy={taughtBy}
      teacher={teacher}
      teachers={teachers}
    />
  );
}

const SHEETS = { grades: GradesSheet, name: NameSheet, room: RoomSheet, shift: ShiftSheet };

/** The class itself: what it's called, who's in which grade, when, where and with whom. */
export function ClassFacts({
  schoolClass,
  teachers,
}: {
  schoolClass: ClassView;
  teachers: readonly Person[];
}) {
  const t = useExtracted();
  const rooms = useRoomNames();
  const shifts = useShiftNames();
  const [open, setOpen] = useState<keyof typeof SHEETS | null>(null);
  const Sheet = open && SHEETS[open];
  const { gradeKeys, grades, id, isAlone, name, room, seesKeys, shift } = schoolClass;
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
            description: "[profile-or-buddy-name] What a person, a class or a role is called.",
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
        {!isAlone && <ClassTeacher schoolClass={schoolClass} teachers={teachers} />}
        {seesKeys && (
          <ListRowLink href={getClassKeysPath(id)}>
            <ListRowIcon>
              <KeyRoundIcon aria-hidden="true" />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>{t("How students log in")}</ListRowTitle>
            </ListRowContent>
          </ListRowLink>
        )}
      </ListGroup>
      {Sheet && <Sheet onClose={() => setOpen(null)} schoolClass={schoolClass} />}
    </>
  );
}
