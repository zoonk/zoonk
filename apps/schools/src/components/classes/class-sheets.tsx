"use client";

import { FormSheet } from "@/components/app/form-sheet";
import { changeClassAction } from "@/lib/class-actions";
import { useChange } from "@/lib/use-change";
import { ROOM_THINGS } from "@zoonk/core/schools/classes/room-things";
import { ChoiceRows } from "@zoonk/learn/_components/choice-rows";
import { Input } from "@zoonk/ui/components/input";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type ClassView } from "./class-setup-view";
import { PickChips } from "./pick-chips";

const MAX_NAME = 40;

type Shift = NonNullable<ClassView["shift"]>;
type RoomThing = NonNullable<ClassView["room"]["has"]>[number];
type SheetProps = { onClose: () => void; schoolClass: ClassView };

export function useShiftNames(): Record<Shift, string> {
  const t = useExtracted();

  return {
    afternoon: t({ description: "When a class is at school.", message: "Afternoon" }),
    evening: t({ description: "When a class is at school.", message: "Evening" }),
    fullDay: t({ description: "When a class is at school.", message: "Full day" }),
    morning: t({ description: "When a class is at school.", message: "Morning" }),
  };
}

export function useRoomNames(): Record<RoomThing, string> {
  const t = useExtracted();

  return {
    phone: t({
      description: "What a classroom has: only the teacher's phone.",
      message: "One phone",
    }),
    projector: t({ description: "What a classroom has.", message: "Projector" }),
    tablets: t({
      description: "What a classroom has for students.",
      message: "Tablets or computers",
    }),
  };
}

const SHIFTS = ["morning", "afternoon", "evening", "fullDay"] as const;
export function NameSheet({ onClose, schoolClass: { id, name } }: SheetProps) {
  const t = useExtracted();
  const { change, pending } = useChange();
  const [draft, setDraft] = useState(name);

  return (
    <FormSheet
      busy={pending}
      canSave={draft.trim() !== "" && draft.trim() !== name}
      onClose={onClose}
      onSubmit={() =>
        change(() => changeClassAction({ classId: id, name: draft }), {
          onDone: onClose,
          why: { nameTaken: t("There’s already a class with that name.") },
        })
      }
      title={t({
        description: "[item-name] What a school, a class, a subject or a role is called.",
        id: "itemName",
        message: "Name",
      })}
    >
      <Input
        aria-label={t({
          description: "[item-name] What a school, a class, a subject or a role is called.",
          id: "itemName",
          message: "Name",
        })}
        autoComplete="off"
        maxLength={MAX_NAME}
        onChange={(event) => setDraft(event.target.value)}
        required
        value={draft}
      />
    </FormSheet>
  );
}

export function GradesSheet({ onClose, schoolClass: { gradeKeys, grades, id } }: SheetProps) {
  const t = useExtracted();
  const { change, pending } = useChange();
  const [picked, setPicked] = useState(gradeKeys);

  return (
    <FormSheet
      busy={pending}
      canSave={picked.length > 0}
      onClose={onClose}
      onSubmit={() =>
        change(() => changeClassAction({ classId: id, gradeKeys: picked }), {
          onDone: onClose,
          why: { gradeInUse: t("Someone in this class is in the grade you took out.") },
        })
      }
      title={t("Grade")}
    >
      <PickChips
        isTitled
        label={t("Grade")}
        onChange={setPicked}
        options={grades}
        picked={picked}
      />
    </FormSheet>
  );
}

export function ShiftSheet({ onClose, schoolClass: { id, shift } }: SheetProps) {
  const t = useExtracted();
  const names = useShiftNames();
  const { change, pending } = useChange();
  const [picked, setPicked] = useState(shift);

  return (
    <FormSheet
      busy={pending}
      canSave={picked !== null && picked !== shift}
      onClose={onClose}
      onSubmit={() =>
        change(() => changeClassAction({ classId: id, shift: picked }), { onDone: onClose })
      }
      title={t("When they’re at school")}
    >
      <ChoiceRows
        choices={SHIFTS.map((value) => ({ label: names[value], value }))}
        label={t("When they’re at school")}
        onChange={setPicked}
        value={picked}
      />
    </FormSheet>
  );
}

const ONLY_BOARD = "board";

export function RoomSheet({ onClose, schoolClass: { id, room } }: SheetProps) {
  const t = useExtracted();
  const names = useRoomNames();
  const { change, pending } = useChange();
  const [has, setHas] = useState<readonly RoomThing[] | undefined>(room.has);

  const board = t({
    description: "What a classroom has: nothing but a board to write on.",
    message: "Only a board",
  });

  const picked: readonly string[] = has?.length === 0 ? [ONLY_BOARD] : (has ?? []);

  function pick(next: string[]) {
    const isBoard = next.includes(ONLY_BOARD) && !picked.includes(ONLY_BOARD);
    setHas(isBoard ? [] : ROOM_THINGS.filter((thing) => next.includes(thing)));
  }

  return (
    <FormSheet
      busy={pending}
      canSave={has !== undefined}
      onClose={onClose}
      onSubmit={() =>
        change(() => changeClassAction({ classId: id, room: { has: [...(has ?? [])] } }), {
          onDone: onClose,
        })
      }
      title={t("What the room has")}
    >
      <PickChips
        isTitled
        label={t("What the room has")}
        onChange={pick}
        options={[
          ...ROOM_THINGS.map((key) => ({ key, name: names[key] })),
          { key: ONLY_BOARD, name: board },
        ]}
        picked={picked}
      />
    </FormSheet>
  );
}
