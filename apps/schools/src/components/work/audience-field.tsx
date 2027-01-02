"use client";

import { PersonFace } from "@zoonk/learn/_components/person-face";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { Button } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { EnterButton } from "@zoonk/ui/components/enter-button";
import { Toggle } from "@zoonk/ui/components/toggle";
import { ChevronsUpDownIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { PickStudents } from "../look/pick-students";
import { ON_COVER_CLASS } from "../look/school-cover";
import { type Audience, type GivenTo, useAudienceWords } from "./use-audience";

type Student = Pick<GivenTo["students"][number], "enrollmentId" | "name" | "personId">;

/** A class, and everybody in it something could be for. */
type Everybody = Pick<GivenTo, "className" | "isForAll"> & { students: readonly Student[] };

const SHOWN = 3;
const SMALL = 20;

/** Their grounds alone: at this size nobody reads initials. */
function SomeFaces({ students }: { students: readonly Student[] }) {
  return (
    <span aria-hidden="true" className="flex">
      {students.slice(0, SHOWN).map(({ name, personId }) => (
        <span className="ring-background -ms-1.5 rounded-full ring-2 first:ms-0" key={personId}>
          <PersonFace isNamed person={{ id: personId, name: name.full }} size={SMALL}>
            <span />
          </PersonFace>
        </span>
      ))}
    </span>
  );
}

function AudienceSheet({
  audience,
  given,
  onClose,
  onPick,
  these,
}: {
  audience: Audience;
  given: Everybody;
  onClose: () => void;
  onPick: (audience: Audience) => void;
  these: Audience;
}) {
  const t = useExtracted();
  const { everybody, nameField } = useAudienceWords(given);
  const all = given.students.map(({ enrollmentId }) => enrollmentId);
  const [picked, setPicked] = useState<Audience>(audience);
  const ids = picked ?? all;
  const isThese = these?.length === ids.length && these.every((id) => ids.includes(id));

  return (
    <Drawer onOpenChange={(open) => !open && onClose()} open>
      <DrawerPopup opensOnField={false}>
        <SheetHeader>
          <DrawerTitle>{nameField([])}</DrawerTitle>
        </SheetHeader>
        <DrawerContent className="pt-2">
          <PickStudents
            everybody={everybody}
            onPick={(now) => setPicked(now.length === all.length ? null : now)}
            picked={ids}
            students={given.students}
          >
            {these && (
              <Toggle
                onPressedChange={() => setPicked(these)}
                pressed={isThese}
                size="lg"
                variant="outline"
              >
                {nameField(these)}
              </Toggle>
            )}
          </PickStudents>
        </DrawerContent>
        <DrawerFooter>
          <span className="me-auto self-center text-sm font-medium tabular-nums" role="status">
            {t({
              description: "How many of a class something is for, such as 24 of 26.",
              message: "{count, number} of {of, number}",
              values: { count: ids.length, of: all.length },
            })}
          </span>
          <EnterButton
            disabled={ids.length === 0}
            onClick={() => {
              onPick(picked);
              onClose();
            }}
          >
            {t({
              description: "[button] Closes a sheet, keeping what was picked.",
              message: "Done",
            })}
          </EnterButton>
        </DrawerFooter>
      </DrawerPopup>
    </Drawer>
  );
}

/** Whom it's for, already answered. A press opens the class, where a tap leaves somebody out. */
export function AudienceField({
  audience,
  className = ON_COVER_CLASS,
  given,
  onPick,
  these = null,
}: {
  audience: Audience;
  className?: string;
  given: Everybody;
  onPick: (audience: Audience) => void;
  /** The ones the teacher came here for. */
  these?: Audience;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const { nameField } = useAudienceWords(given);
  const { students } = given;

  return (
    <>
      <Button
        aria-haspopup="dialog"
        className={className}
        onClick={() => setIsOpen(true)}
        size="lg"
        variant="outline"
      >
        <SomeFaces
          students={
            audience
              ? students.filter(({ enrollmentId }) => audience.includes(enrollmentId))
              : students
          }
        />
        <span className="min-w-0 wrap-anywhere">{nameField(audience)}</span>
        <ChevronsUpDownIcon
          aria-hidden="true"
          className="text-muted-foreground"
          data-icon="inline-end"
        />
      </Button>
      {isOpen && (
        <AudienceSheet
          audience={audience}
          given={given}
          onClose={() => setIsOpen(false)}
          onPick={onPick}
          these={these}
        />
      )}
    </>
  );
}
