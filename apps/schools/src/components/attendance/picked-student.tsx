"use client";

import { type Roll } from "@zoonk/core/schools/attendance/see-roll";
import { readName } from "@zoonk/core/schools/places/read-name";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import {
  Drawer,
  DrawerContent,
  DrawerPopup,
  DrawerTitle,
  DrawerTrigger,
} from "@zoonk/ui/components/drawer";
import { Toggle } from "@zoonk/ui/components/toggle";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type RollCode, findCode } from "./roll-marks";

type Student = Roll["students"][number];

function ReasonList({
  nameOf,
  onPick,
  picked,
  reasons,
}: {
  nameOf: (code: RollCode) => string;
  onPick: (code: RollCode) => void;
  picked: RollCode | null;
  reasons: readonly RollCode[];
}) {
  return (
    <ListGroup>
      {reasons.map((reason) => (
        <ListRowButton
          aria-pressed={reason === picked}
          chevron={false}
          key={reason.key}
          onClick={() => onPick(reason)}
        >
          <ListRowContent>
            <ListRowTitle>{nameOf(reason)}</ListRowTitle>
          </ListRowContent>
          {reason === picked && <DoneMark className="self-center" />}
        </ListRowButton>
      ))}
    </ListGroup>
  );
}

function Reasons({
  code,
  nameOf,
  onPick,
  reasons,
  student: { name, told },
}: {
  code: RollCode | null;
  nameOf: (code: RollCode) => string;
  onPick: (code: RollCode) => void;
  reasons: readonly RollCode[];
  student: Student;
}) {
  const t = useExtracted();
  const [open, setOpen] = useState(false);
  const picked = reasons.find(({ key }) => key === code?.key) ?? null;

  const pick = (reason: RollCode) => {
    onPick(reason);
    setOpen(false);
  };

  return (
    <Drawer onOpenChange={setOpen} open={open}>
      <DrawerTrigger
        render={
          <Toggle className="max-w-36" pressed={picked !== null} size="lg" variant="outline" />
        }
      >
        <span className="truncate">{picked ? nameOf(picked) : t("Why…")}</span>
      </DrawerTrigger>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>{name.full}</DrawerTitle>
        </SheetHeader>
        <DrawerContent className="flex flex-col gap-4">
          {told && (told.comesLater || told.words) && (
            <div className="flex flex-col gap-1 text-sm">
              {told.comesLater && (
                <span className="font-medium">
                  {t({
                    description: "A family said their child comes later.",
                    message: "Coming later",
                  })}
                </span>
              )}
              {told.words && <blockquote>{told.words}</blockquote>}
            </div>
          )}
          <ReasonList nameOf={nameOf} onPick={pick} picked={picked} reasons={reasons} />
        </DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}

/** Late, or a reason, for whoever was tapped last. */
export function PickedStudent({
  code,
  codes,
  languages,
  onPick,
  student,
}: {
  code: RollCode | null;
  codes: readonly RollCode[];
  languages: string[];
  onPick: (code: RollCode) => void;
  student: Student;
}) {
  const language = useAppLocale();
  const nameOf = ({ label }: RollCode) => readName({ language, languages, name: label });
  const [away, late] = [findCode(codes, "unexcused"), findCode(codes, "late")];
  const quick = [away, late].filter((one) => one !== null);
  const reasons = codes.filter((one) => !quick.includes(one));

  return (
    <>
      <span className="me-auto min-w-0 truncate text-base font-semibold lg:me-3">
        {student.name.short}
      </span>
      {quick.map((one) => (
        <Toggle
          key={one.key}
          onPressedChange={() => onPick(one)}
          pressed={code?.key === one.key}
          size="lg"
          variant="outline"
        >
          {nameOf(one)}
        </Toggle>
      ))}
      {reasons.length > 0 && (
        <Reasons code={code} nameOf={nameOf} onPick={onPick} reasons={reasons} student={student} />
      )}
    </>
  );
}
