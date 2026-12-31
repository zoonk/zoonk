"use client";

import { FaceWall, FaceWallPerson } from "@zoonk/learn/_components/face-wall";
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
import { ON_COVER_CLASS } from "../look/school-cover";
import { type Audience, type GivenTo, toAudience, useAudienceWords } from "./use-audience";

type Student = GivenTo["students"][number];

const SHOWN = 3;
const SMALL = 20;
const WALL = 44;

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
  given: GivenTo;
  onClose: () => void;
  onPick: (audience: Audience) => void;
  these: Audience;
}) {
  const t = useExtracted();
  const { everybody, nameField } = useAudienceWords(given);
  const all = given.students.map(({ enrollmentId }) => enrollmentId);
  const [ids, setIds] = useState<readonly string[]>(audience ?? all);
  const isAll = ids.length === all.length;
  const isThese = these?.length === ids.length && these.every((id) => ids.includes(id));

  return (
    <Drawer onOpenChange={(open) => !open && onClose()} open>
      <DrawerPopup opensOnField={false}>
        <SheetHeader>
          <DrawerTitle>{t("Who is it for?")}</DrawerTitle>
        </SheetHeader>
        <DrawerContent className="flex flex-col gap-5 pt-2">
          <div className="flex flex-wrap gap-2">
            <Toggle
              onPressedChange={() => setIds(isAll ? [] : all)}
              pressed={isAll}
              size="lg"
              variant="outline"
            >
              {everybody}
            </Toggle>
            {these && (
              <Toggle
                onPressedChange={() => setIds(these)}
                pressed={isThese}
                size="lg"
                variant="outline"
              >
                {nameField(these)}
              </Toggle>
            )}
          </div>
          <FaceWall className="mx-0! justify-between" size={WALL}>
            {given.students.map(({ enrollmentId, name, personId }) => {
              const isPicked = ids.includes(enrollmentId);

              return (
                <FaceWallPerson
                  isPicked={isPicked}
                  key={enrollmentId}
                  label={name.short}
                  open={{
                    onClick: () =>
                      setIds(
                        isPicked ? ids.filter((id) => id !== enrollmentId) : [...ids, enrollmentId],
                      ),
                  }}
                  person={{ id: personId, name: name.full }}
                >
                  {/* A class picked whole would be a wall of black: each keeps their ground, and the check says it. */}
                  <span className="text-[34cqw] leading-none font-medium">{name.initials}</span>
                </FaceWallPerson>
              );
            })}
          </FaceWall>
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
              onPick(toAudience({ ids: [...ids], students: given.students }));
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
  given,
  onPick,
  these,
}: {
  audience: Audience;
  given: GivenTo;
  onPick: (audience: Audience) => void;
  /** The ones the teacher came here for. */
  these: Audience;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const { nameField } = useAudienceWords(given);
  const { students } = given;

  return (
    <>
      <Button
        aria-haspopup="dialog"
        className={ON_COVER_CLASS}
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
