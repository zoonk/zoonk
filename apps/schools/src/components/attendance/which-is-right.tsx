"use client";

import { usePhoneRolls } from "@/offline/use-phone-rolls";
import { type WaitingRoll, answerTheirs } from "@/offline/waiting-rolls";
import { readName } from "@zoonk/core/schools/places/read-name";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { Toggle } from "@zoonk/ui/components/toggle";
import { useExtracted } from "next-intl";
import { Fragment, useState } from "react";

type Side = "mine" | "theirs";

function codeIn(marks: WaitingRoll["input"]["marks"], id: string): string | null {
  return marks.find(({ enrollmentId }) => enrollmentId === id)?.code ?? null;
}

function Choice({
  roll,
  theirs,
}: {
  roll: WaitingRoll;
  theirs: NonNullable<WaitingRoll["theirs"]>;
}) {
  const t = useExtracted();
  const language = useAppLocale();
  const [sides, setSides] = useState<Partial<Record<string, Side>>>({});
  const { codes, input, languages, names } = roll;

  const different = Object.keys(names).filter(
    (id) => codeIn(input.marks, id) !== codeIn(theirs.marks, id),
  );

  const nameOf = (key: string | null) => {
    const code = codes.find((one) => one.key === key);
    return code ? readName({ language, languages, name: code.label }) : t("Here");
  };

  const codeOn = (id: string, side: Side) =>
    codeIn(side === "mine" ? input.marks : theirs.marks, id);

  const nameSide = (id: string, side: Side) => {
    const values = { mark: nameOf(codeOn(id, side)), name: names[id] ?? "" };

    return side === "mine"
      ? t("{name}: {mark}, as you said", values)
      : t("{name}: {mark}, as they said", values);
  };

  const settle = () => {
    const marks = Object.keys(names).flatMap((enrollmentId) => {
      const code = codeOn(enrollmentId, sides[enrollmentId] ?? "mine");
      return code ? [{ code, enrollmentId }] : [];
    });

    void answerTheirs(roll, marks);
  };

  return (
    <>
      <SheetHeader>
        <DrawerTitle>{t("Which is right?")}</DrawerTitle>
        <DrawerDescription>{roll.className}</DrawerDescription>
      </SheetHeader>
      <DrawerContent>
        <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2 text-sm">
          <span aria-hidden="true" />
          <span aria-hidden="true" className="text-muted-foreground px-2.5 text-center text-xs">
            {t("You")}
          </span>
          <span aria-hidden="true" className="text-muted-foreground px-2.5 text-center text-xs">
            {theirs.takenBy ?? t("Someone else")}
          </span>
          {different.map((id) => (
            <Fragment key={id}>
              <span className="font-medium wrap-break-word">{names[id]}</span>
              {(["mine", "theirs"] as const).map((one) => (
                <Toggle
                  aria-label={nameSide(id, one)}
                  key={one}
                  onPressedChange={() => setSides({ ...sides, [id]: one })}
                  pressed={(sides[id] ?? "mine") === one}
                  size="lg"
                  variant="outline"
                >
                  {nameOf(codeOn(id, one))}
                </Toggle>
              ))}
            </Fragment>
          ))}
        </div>
      </DrawerContent>
      <DrawerFooter>
        <EnterButton className="w-full" onClick={settle} size="lg">
          {t("Save")}
        </EnterButton>
      </DrawerFooter>
    </>
  );
}

/** Two people said something different about the same class. Closed, it's asked again on the next visit. */
export function WhichIsRight() {
  const { waiting } = usePhoneRolls();
  const [later, setLater] = useState<readonly string[]>([]);
  const roll = waiting.find(({ key, theirs }) => theirs !== null && !later.includes(key));

  return (
    <Drawer
      onOpenChange={(open) => !open && roll && setLater([...later, roll.key])}
      open={Boolean(roll)}
    >
      <DrawerPopup>
        {roll?.theirs && <Choice key={roll.key} roll={roll} theirs={roll.theirs} />}
      </DrawerPopup>
    </Drawer>
  );
}
